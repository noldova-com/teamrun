/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IOpeningSight } from "../../interfaces/i-opening-sight.ts";

export class OpeningSight implements IOpeningSight {
  public readonly changes: number;
  public readonly last: number | null;
  public readonly shown: number | null;

  public constructor(shown: number | null, last: number | null = shown, changes: number = 0) {
    this.changes = changes;
    this.last = last;
    this.shown = shown;
  }
}
