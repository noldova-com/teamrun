/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync, readlinkSync, realpathSync } from "node:fs";
import { win32 } from "node:path";

import "@noldova/context.core";

import type { KnownDrive } from "../../models/known-drive.js";
import { Resources } from "../../resources.js";
import { FolderCase } from "../checks/folder-case.js";
import { KnownDrives } from "../projects/known-drives.js";
import { FileSystemErrors } from "./file-system-errors.js";

export class ToolPaths {
  public readonly folders: readonly string[];
  private readonly platform: string;
  private readonly linkOf: (path: string) => string | null;
  private readonly realPathOf: (path: string) => string;
  private readonly driveOf: (letter: string) => KnownDrive | null;
  private readonly letterCase: FolderCase = new FolderCase(this);
  private readonly plain: Set<string> = new Set();
  private readonly realShares: Map<string, string | null> = new Map();

  public constructor(folders: readonly string[], platform: string = process.platform, linkOf: (path: string) => string | null = ToolPaths.readLink,
    realPathOf: (path: string) => string = realpathSync.native, driveOf: (letter: string) => KnownDrive | null = t => KnownDrives.shared.find(t)) {
    this.folders = platform === Resources.windowsPlatform ? folders.map(t => win32.resolve(t)) : [...folders];
    this.platform = platform;
    this.linkOf = linkOf;
    this.realPathOf = realPathOf;
    this.driveOf = driveOf;
  }

  public reach(path: string): string | null {
    if (this.platform !== Resources.windowsPlatform)
      return path;
    if (path.includes(Resources.nullSeparator))
      return null;
    try {
      return this.follow(win32.resolve(path));
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return null;
    }
  }

  public isLetterCaseIgnored(folder: string): boolean {
    return this.letterCase.isIgnored(folder);
  }

  public isNear(path: string): boolean {
    if (this.platform !== Resources.windowsPlatform)
      return true;
    const share = ToolPaths.shareOf(path);
    return Object.isNull(share) || this.folders.some(t => ToolPaths.shareOf(t) === share);
  }

  public startOf(path: string): string {
    return this.folders.find(t => ToolPaths.isUnder(t, path)) ?? win32.parse(path).root;
  }

  public otherDriveOf(path: string): string | null {
    const letter = ToolPaths.letterOf(path);
    return this.folders.some(t => ToolPaths.letterOf(t) === letter) ? null : letter;
  }

  private isReallyNear(path: string): boolean {
    return this.isNear(path) || this.folders.some(t => this.realShareOf(t) === ToolPaths.shareOf(path));
  }

  private follow(path: string): string | null {
    let target = path;
    for (let hops = 0; hops <= Resources.maximumLinkHops; hops++) {
      if (!this.isReallyNear(target))
        return null;
      const letter = this.otherDriveOf(target);
      const drive = Object.isNull(letter) ? null : this.driveOf(letter);
      if (!Object.isNull(letter) && Object.isNull(drive))
        return null;
      const next = Object.isNull(drive) || Object.isNull(drive.target) ? this.pastFirstLink(target)
        : win32.join(drive.target, target.slice(win32.parse(target).root.length));
      if (Object.isNull(next))
        return target;
      target = next;
    }
    return null;
  }

  private pastFirstLink(path: string): string | null {
    let current = this.startOf(path);
    const parts = win32.relative(current, path).split(win32.sep).filter(t => t.length > 0);
    for (const [index, part] of parts.entries()) {
      const folder = current;
      current = win32.join(folder, part);
      if (this.plain.has(current))
        continue;
      const link = this.linkOf(current);
      if (!Object.isNull(link))
        return win32.resolve(folder, link, ...parts.slice(index + 1));
      this.plain.add(current);
    }
    return null;
  }

  private realShareOf(folder: string): string | null {
    const known = this.realShares.get(folder);
    if (!Object.isUndefined(known))
      return known;
    const share = this.readRealShare(folder);
    this.realShares.set(folder, share);
    return share;
  }

  private readRealShare(folder: string): string | null {
    try {
      return ToolPaths.shareOf(win32.resolve(this.realPathOf(folder)));
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return null;
    }
  }

  private static isUnder(folder: string, path: string): boolean {
    const away = win32.relative(folder, path);
    return !win32.isAbsolute(away) && !Resources.parentPathPattern.test(away);
  }

  private static letterOf(path: string): string | null {
    return Resources.driveRootPattern.exec(win32.parse(path).root)?.[1]?.toUpperCase() ?? null;
  }

  private static shareOf(path: string): string | null {
    if (!Resources.linkedNetworkPathPattern.test(path) || Resources.localDevicePathPattern.test(path))
      return null;
    return path.replace(Resources.deviceSharePrefixPattern, String.empty).split(win32.sep).filter(t => t.length > 0).slice(0, 2)
      .join(win32.sep).toLowerCase();
  }

  private static readLink(path: string): string | null {
    return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true ? readlinkSync(path) : null;
  }
}
