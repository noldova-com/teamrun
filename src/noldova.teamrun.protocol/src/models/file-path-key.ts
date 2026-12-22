/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class FilePathKey {
  public static of(path: string): string {
    const slashed = FilePathKey.slashed(path);
    return Resources.drivePathPattern.test(path) || path.includes(Resources.backslash) ? slashed.toLowerCase() : slashed;
  }

  public static slashed(path: string): string {
    return path.replaceAll(Resources.backslash, Resources.slash);
  }
}
