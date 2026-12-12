/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ModeMarks {
  public readonly editsUnasked: readonly string[];
  public readonly readOnly: readonly string[];
  public readonly asks: readonly string[];
  public readonly unrestricted: readonly string[];

  public constructor(editsUnasked: readonly string[], readOnly: readonly string[], asks: readonly string[] = [], unrestricted: readonly string[] = []) {
    this.editsUnasked = editsUnasked;
    this.readOnly = readOnly;
    this.asks = asks;
    this.unrestricted = unrestricted;
  }
}
