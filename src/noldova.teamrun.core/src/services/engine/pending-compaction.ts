/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class PendingCompaction {
  public readonly chatId: string;
  public readonly stop: AbortController;
  public readonly giveUp: AbortController;
  public work: Promise<void>;

  public constructor(chatId: string) {
    this.chatId = chatId;
    this.stop = new AbortController();
    this.giveUp = new AbortController();
    this.work = Promise.resolve();
  }
}
