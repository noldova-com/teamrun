/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WakeAloneCase {
  public readonly kind: string;
  public readonly chatId: string;
  public readonly end: string | null;
  public readonly words: readonly string[];

  public constructor(kind: string, chatId: string, end: string | null, words: readonly string[]) {
    this.kind = kind;
    this.chatId = chatId;
    this.end = end;
    this.words = words;
  }
}
