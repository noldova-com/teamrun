/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PartSpecs {
  public readonly files: readonly string[];
  public readonly seconds: number;
  public readonly untimed: readonly string[];

  public constructor(files: readonly string[], seconds: number, untimed: readonly string[]) {
    this.files = files;
    this.seconds = seconds;
    this.untimed = untimed;
  }
}
