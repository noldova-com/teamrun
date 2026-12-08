/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReplyTops {
  public readonly firstText: number;
  public readonly run: number;
  public readonly lastText: number;

  public constructor(firstText: number, run: number, lastText: number) {
    this.firstText = firstText;
    this.run = run;
    this.lastText = lastText;
  }
}
