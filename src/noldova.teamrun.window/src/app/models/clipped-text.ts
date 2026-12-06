/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClippedText {
  public readonly sequence: number;
  public readonly shown: number;
  public readonly length: number;

  public constructor(sequence: number, shown: number, length: number) {
    this.sequence = sequence;
    this.shown = shown;
    this.length = length;
  }
}
