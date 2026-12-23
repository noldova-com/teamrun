/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { lstat, readlink, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { ReadProgress } from "../../models/read-progress.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";

export class FileWithin {
  public static async findAsync(root: string, path: string, progress: ReadProgress = new ReadProgress()): Promise<string | null> {
    try {
      const target = await FileWithin.resolveAsync(await progress.afterAsync(realpath(root)), root, path, progress);
      return !Object.isNull(target) && (await progress.afterAsync(lstat(target))).isFile() ? target : null;
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return null;
    }
  }

  public static isInside(folder: string, path: string): boolean {
    const away = relative(folder, path);
    return !isAbsolute(away) && !Resources.parentPathPattern.test(away);
  }

  private static async resolveAsync(real: string, root: string, path: string, progress: ReadProgress): Promise<string | null> {
    const parts = [path];
    let current = real;
    let links = 0;
    for (let part = parts.shift(); !Object.isUndefined(part); part = parts.shift()) {
      if (isAbsolute(part)) {
        const within = FileWithin.partsWithin(real, root, part);
        if (Object.isNull(within))
          return null;
        parts.unshift(...within);
        current = real;
        continue;
      }
      const next = join(current, part);
      if (!(await progress.afterAsync(lstat(next))).isSymbolicLink()) {
        current = next;
        continue;
      }
      links += 1;
      if (links > Resources.maximumLinkHops)
        return null;
      parts.unshift(resolve(current, await progress.afterAsync(readlink(next))));
    }
    return current;
  }

  private static partsWithin(real: string, root: string, path: string): string[] | null {
    const base = [real, root].find(t => FileWithin.isInside(t, path));
    return Object.isUndefined(base) ? null : relative(base, path).split(sep).filter(t => t.length > 0);
  }
}
