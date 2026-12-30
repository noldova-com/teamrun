/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ActivityLine {
  public readonly time: number;
  public readonly line: string;

  public constructor(time: number, line: string) {
    this.time = time;
    this.line = line;
  }
}
