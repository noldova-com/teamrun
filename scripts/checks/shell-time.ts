/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ShellTime {
  public readonly seconds: number;
  public readonly moment: number;

  public constructor(seconds: number, moment: number) {
    this.seconds = seconds;
    this.moment = moment;
  }
}
