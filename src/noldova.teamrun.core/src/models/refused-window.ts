/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RefusedWindow {
  public readonly name: string;
  public readonly percent: number;

  public constructor(name: string, percent: number) {
    this.name = name;
    this.percent = percent;
  }
}
