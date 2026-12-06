/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync, realpathSync, type Stats } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";

import { Resources } from "../resources.js";
import { SavedImageFile } from "./saved-image-file.js";

export class ScratchFolder {
  public static holds(scratch: string | null, path: unknown, stat: (path: string) => Stats | undefined = ScratchFolder.statOf): boolean {
    if (Object.isNull(scratch) || !Object.isString(path) || !isAbsolute(path))
      return false;
    try {
      const target = stat(resolve(path));
      if (!Object.isUndefined(target) && !target.isDirectory() && target.nlink > 1)
        return false;
      return SavedImageFile.isInside(ScratchFolder.realOf(resolve(scratch), stat), ScratchFolder.realOf(resolve(path), stat));
    }
    catch (error: unknown) {
      if (ScratchFolder.isFileSystemError(error))
        return false;
      throw error;
    }
  }

  public static holdsAll(scratch: string | null, paths: readonly unknown[]): boolean {
    return paths.length > 0 && paths.every(t => ScratchFolder.holds(scratch, t));
  }

  private static statOf(path: string): Stats | undefined {
    return lstatSync(path, { throwIfNoEntry: false });
  }

  private static realOf(path: string, stat: (path: string) => Stats | undefined): string {
    const missing: string[] = [];
    let current = path;
    while (Object.isUndefined(stat(current)) && dirname(current) !== current) {
      missing.unshift(basename(current));
      current = dirname(current);
    }
    return join(realpathSync.native(current), ...missing);
  }

  private static isFileSystemError(error: unknown): boolean {
    return error instanceof Error && "code" in error && Object.isString(error.code) && Resources.scratchFileSystemErrorCodes.includes(error.code);
  }
}
