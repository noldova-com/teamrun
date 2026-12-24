/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ResetAnswerCase {
  public readonly answer: string;
  public readonly said: string;

  public constructor(answer: string, said: string) {
    this.answer = answer;
    this.said = said;
  }
}
