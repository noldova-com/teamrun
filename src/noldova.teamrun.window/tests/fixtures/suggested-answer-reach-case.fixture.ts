/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SuggestedAnswerReachCase {
  public readonly kind: string;
  public readonly line: string;
  public readonly answer: string;
  public readonly draft: string;
  public readonly text: string;

  public constructor(kind: string, line: string, answer: string, draft: string, text: string) {
    this.kind = kind;
    this.line = line;
    this.answer = answer;
    this.draft = draft;
    this.text = text;
  }
}
