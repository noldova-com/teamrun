/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TerminalName {
  public readonly title: string;
  public readonly sequence: number;

  public constructor(title: string, sequence: number) {
    this.title = title;
    this.sequence = sequence;
  }
}
