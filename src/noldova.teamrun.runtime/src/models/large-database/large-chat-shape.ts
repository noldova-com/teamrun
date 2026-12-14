/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LargeChatShape {
  public readonly chats: number;
  public readonly pairs: number;
  public readonly interval: number;

  public constructor(chats: number, pairs: number, interval: number) {
    this.chats = chats;
    this.pairs = pairs;
    this.interval = interval;
  }
}
