/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";

import { SavedImageFile } from "./saved-image-file.js";

export class ScratchFolder {
  public static holds(scratch: string | null, path: unknown): boolean {
    if (Object.isNull(scratch) || !Object.isString(path) || !isAbsolute(path))
      return false;
    const folder = ScratchFolder.realOf(resolve(scratch));
    const real = ScratchFolder.realOf(resolve(path));
    return !Object.isNull(folder) && !Object.isNull(real) && SavedImageFile.isInside(folder, real);
  }

  public static holdsAll(scratch: string | null, paths: readonly unknown[]): boolean {
    return paths.length > 0 && paths.every(t => ScratchFolder.holds(scratch, t));
  }

  private static realOf(path: string): string | null {
    const missing: string[] = [];
    try {
      let current = path;
      while (Object.isNullOrUndefined(lstatSync(current, { throwIfNoEntry: false }))) {
        if (dirname(current) === current)
          return null;
        missing.unshift(basename(current));
        current = dirname(current);
      }
      return join(realpathSync.native(current), ...missing);
    }
    catch {
      return null;
    }
  }
}
