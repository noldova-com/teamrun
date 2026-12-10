/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SummaryPrompt {
  public readonly through: number;
  public readonly text: string;

  public constructor(through: number, text: string) {
    this.through = through;
    this.text = text;
  }
}
