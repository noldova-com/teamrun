/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClippedNote {
  public readonly sequence: number;
  public readonly text: string;

  public constructor(sequence: number, text: string) {
    this.sequence = sequence;
    this.text = text;
  }
}
