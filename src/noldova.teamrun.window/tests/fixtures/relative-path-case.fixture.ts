/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ShownPath } from "./shown-path.fixture";

export class RelativePathCase {
  public readonly root: string;
  public readonly paths: readonly string[];
  public readonly shown: readonly ShownPath[];

  public constructor(root: string, paths: readonly string[], shown: readonly ShownPath[]) {
    this.root = root;
    this.paths = paths;
    this.shown = shown;
  }
}
