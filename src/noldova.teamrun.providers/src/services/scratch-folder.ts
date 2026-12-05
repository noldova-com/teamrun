/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { isAbsolute, resolve } from "node:path";

import "@noldova/context.core";

import { SavedImageFile } from "./saved-image-file.js";

export class ScratchFolder {
  public static holds(scratch: string | null, path: unknown): boolean {
    return !Object.isNull(scratch) && Object.isString(path) && isAbsolute(path) && SavedImageFile.isInside(scratch, resolve(path));
  }

  public static holdsAll(scratch: string | null, paths: readonly unknown[]): boolean {
    return paths.length > 0 && paths.every(t => ScratchFolder.holds(scratch, t));
  }
}
