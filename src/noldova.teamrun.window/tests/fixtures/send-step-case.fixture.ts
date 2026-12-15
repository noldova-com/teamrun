/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SendStepCase {
  public readonly text: string;
  public readonly words: string;

  public constructor(text: string, words: string) {
    this.text = text;
    this.words = words;
  }
}
