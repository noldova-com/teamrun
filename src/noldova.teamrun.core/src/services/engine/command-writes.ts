/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep, win32 } from "node:path";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { CommandTargets } from "../../models/command-targets.js";
import { FileSnapshot } from "../../models/file-snapshot.js";
import { ReplyEvidence } from "../../models/reply-evidence.js";
import { WorkingTreeChange } from "../../models/working-tree-change.js";
import { Resources } from "../../resources.js";
import { HeldDatabases } from "../held-databases.js";
import { LineDiff } from "../line-diff.js";
import { ToolPaths } from "./tool-paths.js";

export class CommandWrites {
  public readonly root: string;
  private readonly folders: readonly string[];
  private readonly rootKey: string;
  private readonly since: number;
  private readonly platform: string;
  private readonly tracked: Map<string, { readonly path: string; readonly before: FileSnapshot | null }> = new Map();
  private budget: number = Resources.maximumEvidenceDiffBytes;
  private isCut: boolean = false;

  public constructor(root: string, since: number, platform: string = process.platform, extraFolders: readonly string[] = []) {
    this.root = root;
    this.folders = [root, ...extraFolders];
    this.rootKey = CommandWrites.folderKey(root, new ToolPaths(this.folders, platform));
    this.since = since;
    this.platform = platform;
  }

  public note(payload: JsonValue): void {
    const paths = new ToolPaths(this.folders, this.platform);
    for (const path of CommandWrites.targetsOf(payload, this.root, this.platform).files) {
      if (Object.isNull(paths.reach(path))) {
        this.isCut = true;
        continue;
      }
      const key = CommandWrites.pathKey(path, paths);
      if (this.tracked.has(key) || !CommandWrites.isOutside(this.rootKey, CommandWrites.folderKey(path, paths)))
        continue;
      if (this.tracked.size >= Resources.maximumEvidenceFiles) {
        this.isCut = true;
        continue;
      }
      this.tracked.set(key, { path, before: this.read(path, paths) });
    }
  }

  public changesSince(isReported: (path: string) => boolean): ReplyEvidence {
    const changes: WorkingTreeChange[] = [];
    const paths = new ToolPaths(this.folders, this.platform);
    let isComplete = !this.isCut;
    for (const { path, before } of this.tracked.values()) {
      if (isReported(path))
        continue;
      const after = this.read(path, paths);
      if (Object.isNull(after)) {
        isComplete = false;
        continue;
      }
      const change = this.changeOf(path, before, after);
      if (!Object.isNull(change))
        changes.push(change);
    }

    return ReplyEvidence.compared(changes, isComplete, true, changes.length, false);
  }

  public static targetsOf(payload: JsonValue, root: string, platform: string = process.platform): CommandTargets {
    if (!CommandWrites.isJsonObject(payload))
      return new CommandTargets([], []);
    const cwd = payload[Resources.cwdField];
    const folder = Object.isString(cwd) ? resolve(root, cwd) : root;
    const writes = payload[ProtocolResources.writesField];
    const unnamed = payload[ProtocolResources.unnamedWritesField];
    const outputs = payload[ProtocolResources.outputWritesField];
    if (!Array.isArray(writes) || !Array.isArray(unnamed))
      return new CommandTargets([], [folder]);

    const files: string[] = [];
    const unnamedIn: string[] = [];
    for (const write of writes) {
      if (!Object.isString(write))
        unnamedIn.push(folder);
      else if (CommandWrites.isRootedWithoutDrive(write, platform))
        unnamedIn.push(win32.dirname(write));
      else
        files.push(CommandWrites.resolveIn(folder, write));
    }
    for (const entry of unnamed)
      unnamedIn.push(!Object.isString(entry) ? folder : CommandWrites.isRootedWithoutDrive(entry, platform) ? entry : CommandWrites.resolveIn(folder, entry));

    const outputFiles: string[] = [];
    for (const output of Array.isArray(outputs) ? outputs : [])
      if (Object.isString(output) && !CommandWrites.isRootedWithoutDrive(output, platform))
        outputFiles.push(CommandWrites.resolveIn(folder, output));

    return new CommandTargets(files, unnamedIn, outputFiles);
  }

  public static folderKey(path: string, paths: ToolPaths): string {
    const target = paths.reach(path);
    if (Object.isNull(target))
      return resolve(path);
    let existing = target;
    while (!existsSync(existing) && dirname(existing) !== existing)
      existing = dirname(existing);
    return join(realpathSync.native(existing), relative(existing, target));
  }

  public static isOutside(root: string, path: string): boolean {
    const child = relative(root, path);
    return isAbsolute(child) || child === Resources.parentDirectory || child.startsWith(Resources.parentDirectory + sep);
  }

  public static pathKey(path: string, paths: ToolPaths): string {
    const absolute = resolve(path);
    const directory = dirname(absolute);
    const target = paths.reach(directory);
    const parent = !Object.isNull(target) && existsSync(target) ? realpathSync.native(target) : directory;
    const key = join(parent, basename(absolute));
    return Object.isNull(target) || paths.isLetterCaseIgnored(parent) ? key.toLowerCase() : key;
  }

  private changeOf(path: string, before: FileSnapshot | null, after: FileSnapshot): WorkingTreeChange | null {
    if ((!Object.isNull(before) && before.exists && !before.isFile) || (after.exists && !after.isFile))
      return null;
    if (Object.isNull(before) || before.isSameAs(after))
      return after.exists && after.modified >= this.since ? new WorkingTreeChange(path, Resources.updateKind, null) : null;
    if (before.exists && after.exists && !Object.isNull(before.text) && before.text === after.text)
      return null;
    const kind = !before.exists ? Resources.addKind : !after.exists ? Resources.deleteKind : Resources.updateKind;
    const old = before.exists ? before.text : String.empty;
    const next = after.exists ? after.text : String.empty;
    const diff = Object.isNull(old) || Object.isNull(next) ? null
      : [Resources.formatDiffFiles(before.exists ? path : null, after.exists ? path : null), ...LineDiff.of(old, next).lines]
        .slice(0, Resources.maximumDiffLines).join(Resources.lineSeparator);
    return new WorkingTreeChange(path, kind, diff);
  }

  private read(path: string, paths: ToolPaths): FileSnapshot | null {
    const target = paths.reach(path);
    if (Object.isNull(target))
      return null;
    try {
      const stat = statSync(target, { throwIfNoEntry: false });
      if (Object.isUndefined(stat))
        return FileSnapshot.missing;
      if (!stat.isFile())
        return new FileSnapshot(true, false, 0, stat.mtimeMs, null);
      if (stat.size > Math.min(Resources.maximumDiffBytes, this.budget) || HeldDatabases.includes(target))
        return new FileSnapshot(true, true, stat.size, stat.mtimeMs, null);
      const content = readFileSync(target);
      this.budget -= content.length;
      return new FileSnapshot(true, true, stat.size, stat.mtimeMs, content.includes(0) ? null : content.toString(Resources.utf8Encoding));
    }
    catch {
      return null;
    }
  }

  private static resolveIn(folder: string, target: string): string {
    if (target === Resources.homeFolder || Resources.homeTargetPattern.test(target))
      return join(homedir(), target.slice(Resources.homeFolder.length));
    return resolve(folder, target);
  }

  private static isRootedWithoutDrive(target: string, platform: string): boolean {
    return platform === Resources.windowsPlatform && Resources.rootedWithoutDrivePattern.test(target);
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
