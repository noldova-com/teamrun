/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CheckerFault {
  public readonly number: number;
  public readonly file: string;
  public readonly line: number | null;
  public readonly text: string;
  public readonly reply: string | null;

  public constructor(number: number, file: string, line: number | null, text: string, reply: string | null = null) {
    this.number = number;
    this.file = file;
    this.line = line;
    this.text = text;
    this.reply = reply;
  }
}
