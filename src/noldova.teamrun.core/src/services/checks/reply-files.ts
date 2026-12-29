/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, dirname, join, relative, resolve, sep } from "node:path";

import "@noldova/context.core";
import { FileChangeReader, type FileEdit, type Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { CommandWrites } from "../engine/command-writes.js";
import { ToolPaths } from "../engine/tool-paths.js";
import { FileWithin } from "../projects/file-within.js";
import { FolderCase } from "./folder-case.js";

export class ReplyFiles {
  private readonly folder: string;
  private readonly place: string;
  private readonly paths: ToolPaths;
  private readonly letterCase: FolderCase;
  private readonly edits: readonly FileEdit[];
  private readonly edited: ReadonlyMap<string, string>;
  private readonly known: ReadonlyMap<string, string>;
  private readonly written: ReadonlyMap<string, string>;

  public constructor(folder: string, replies: readonly Message[]) {
    this.folder = folder;
    this.paths = new ToolPaths([folder]);
    this.place = CommandWrites.folderKey(folder, this.paths);
    this.letterCase = new FolderCase(this.paths);
    const reader = new FileChangeReader();
    this.edits = replies.flatMap(t => reader.editedFilesOf(t));
    this.edited = this.keyed(this.edits.map(t => t.path));
    this.known = this.keyed(this.edits.flatMap(t => [...t.earlierPaths, t.path]));
    this.written = this.keyed(replies.flatMap(t => reader.commandOutputsOf(t)).map(t => t.path));
  }

  public get all(): readonly string[] {
    return [...new Map([...this.written, ...this.known]).values()];
  }

  public get askedOfGit(): readonly string[] {
    return [...new Set([...this.edits.flatMap(t => t.earlierPaths), ...this.written.values()].map(t => this.realNameOf(t)))];
  }

  public has(path: string): boolean {
    return this.known.has(this.keyOf(path));
  }

  public withheldOf(paths: readonly string[], ignored: ReadonlySet<string>): readonly string[] {
    const withheld = new Set<string>();
    for (const { earlierPaths, path } of this.edits)
      if ([...earlierPaths, path].some(t => withheld.has(this.keyOf(t)) || ignored.has(this.realNameOf(t)) || this.isSecret(t)))
        withheld.add(this.keyOf(path));
    return paths.filter(t => withheld.has(this.keyOf(t)) || this.isSecret(t));
  }

  public isOutside(path: string): boolean {
    return !FileWithin.isInside(this.folder, resolve(this.folder, path));
  }

  public nameOf(path: string): string {
    const absolute = resolve(this.folder, path);
    return this.isOutside(absolute) ? absolute : relative(this.folder, absolute).split(sep).join(Resources.checkpointPathSeparator);
  }

  public keyOf(path: string): string {
    const place = this.placeOf(path);
    const isIgnored = this.letterCase.isIgnored(dirname(place));
    return [place.toLowerCase(), ...[place].filter(() => !isIgnored)].join(Resources.nullSeparator);
  }

  public editedBeside(shown: readonly string[]): readonly string[] {
    return ReplyFiles.beside(this.edited, new Set(shown.map(t => this.keyOf(t))));
  }

  public writtenBeside(shown: readonly string[], ignored: ReadonlySet<string>): readonly string[] {
    return ReplyFiles.beside(this.written, new Set([...this.known.keys(), ...shown.map(t => this.keyOf(t))]))
      .filter(t => !ignored.has(this.realNameOf(t)));
  }

  private placeOf(path: string): string {
    const absolute = resolve(this.folder, path);
    return join(CommandWrites.folderKey(dirname(absolute), this.paths), basename(absolute));
  }

  private realNameOf(path: string): string {
    return relative(this.place, this.placeOf(path)).split(sep).join(Resources.checkpointPathSeparator);
  }

  private isSecret(path: string): boolean {
    return Resources.secretFilePattern.test(this.nameOf(path));
  }

  private keyed(paths: readonly string[]): ReadonlyMap<string, string> {
    return new Map(paths.map(t => [this.keyOf(t), t]));
  }

  private static beside(paths: ReadonlyMap<string, string>, keys: ReadonlySet<string>): readonly string[] {
    return [...paths].filter(([key]) => !keys.has(key)).map(([, path]) => path);
  }
}
