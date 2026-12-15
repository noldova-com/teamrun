/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CutEntry } from "./cut-entry.js";

export class HeldCut {
  public readonly key: string;
  public readonly isArray: boolean;
  public readonly entries: readonly CutEntry[];

  public constructor(key: string, isArray: boolean, entries: readonly CutEntry[]) {
    this.key = key;
    this.isArray = isArray;
    this.entries = entries;
  }
}
