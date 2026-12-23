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

import { Resources } from "../../resources.js";
import { FileSystemErrors } from "./file-system-errors.js";

export class ToolPaths {
  private readonly root: string;
  private readonly platform: string;
  private readonly linkOf: (path: string) => string | null;
  private readonly realPathOf: (path: string) => string;
  private readonly plain: Set<string> = new Set();
  private realRoot: string | null = null;

  public constructor(root: string, platform: string = process.platform, linkOf: (path: string) => string | null = ToolPaths.readLink,
    realPathOf: (path: string) => string = realpathSync.native) {
    this.root = platform === Resources.windowsPlatform ? win32.resolve(root) : root;
    this.platform = platform;
    this.linkOf = linkOf;
    this.realPathOf = realPathOf;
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

  private follow(path: string): string | null {
    let target = path;
    for (let hops = 0; hops <= Resources.maximumLinkHops; hops++) {
      if (!this.isNear(target))
        return null;
      const next = this.pastFirstLink(target);
      if (Object.isNull(next))
        return target;
      target = next;
    }
    return null;
  }

  private pastFirstLink(path: string): string | null {
    let current = this.isUnderRoot(path) ? this.root : win32.parse(path).root;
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

  private isUnderRoot(path: string): boolean {
    const away = win32.relative(this.root, path);
    return !win32.isAbsolute(away) && !Resources.parentPathPattern.test(away);
  }

  private isNear(path: string): boolean {
    const share = ToolPaths.shareOf(path);
    return Object.isNull(share) || share === ToolPaths.shareOf(this.root) || share === ToolPaths.shareOf(this.realRootPath());
  }

  private realRootPath(): string {
    this.realRoot ??= this.readRealRoot();
    return this.realRoot;
  }

  private readRealRoot(): string {
    try {
      return win32.resolve(this.realPathOf(this.root));
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return this.root;
    }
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
