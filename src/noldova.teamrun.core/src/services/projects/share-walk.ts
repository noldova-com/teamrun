/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstat, readlink } from "node:fs/promises";
import { win32 } from "node:path";

import "@noldova/context.core";

import { ReachedFolder } from "../../models/reached-folder.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { ToolPaths } from "../engine/tool-paths.js";
import { DriveTargets } from "./drive-targets.js";

export class ShareWalk {
  private readonly linkOfAsync: (path: string) => Promise<string | null>;
  private readonly driveTargetOfAsync: (letter: string) => Promise<string | null>;

  public constructor(linkOfAsync: (path: string) => Promise<string | null> = ShareWalk.readLinkAsync,
    driveTargetOfAsync: (letter: string) => Promise<string | null> = t => new DriveTargets().findAsync(t)) {
    this.linkOfAsync = linkOfAsync;
    this.driveTargetOfAsync = driveTargetOfAsync;
  }

  public static async readLinkAsync(path: string): Promise<string | null> {
    try {
      return (await lstat(path)).isSymbolicLink() ? await readlink(path) : null;
    }
    catch (error) {
      if (!FileSystemErrors.isMissing(error))
        throw error;
      return null;
    }
  }

  public async followAsync(path: string, folders: readonly string[]): Promise<ReachedFolder> {
    if (path.includes(Resources.nullSeparator))
      return new ReachedFolder(path, true);
    const paths = new ToolPaths(folders, Resources.windowsPlatform);
    let target = win32.resolve(path);
    try {
      for (let hops = 0; hops <= Resources.maximumLinkHops && paths.isNear(target); hops++) {
        const next = await this.nextOfAsync(target, paths);
        if (Object.isNull(next))
          return new ReachedFolder(target, true);
        target = next;
      }
    }
    catch {
      return new ReachedFolder(target, false);
    }
    return new ReachedFolder(target, false);
  }

  private async nextOfAsync(path: string, paths: ToolPaths): Promise<string | null> {
    let current = paths.startOf(path);
    const rest = path.slice(current.length);
    const letter = ShareWalk.letterOf(current);
    if (!Object.isNull(letter) && !paths.folders.some(t => ShareWalk.letterOf(win32.parse(t).root) === letter)) {
      const target = await this.driveTargetOfAsync(letter);
      if (!Object.isNull(target))
        return win32.join(target, rest);
    }

    const parts = rest.split(win32.sep).filter(t => t.length > 0);
    for (const [index, part] of parts.entries()) {
      const folder = current;
      current = win32.join(folder, part);
      const link = await this.linkOfAsync(current);
      if (!Object.isNull(link))
        return win32.resolve(folder, link, ...parts.slice(index + 1));
    }
    return null;
  }

  private static letterOf(root: string): string | null {
    return Resources.driveRootPattern.exec(root)?.[1]?.toUpperCase() ?? null;
  }
}
