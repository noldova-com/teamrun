/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat, Provider } from "@noldova/teamrun.protocol";

export class HeldReply {
  public readonly chat: Chat;
  public readonly work: Provider;
  public readonly reply: string;

  public constructor(chat: Chat, work: Provider, reply: string) {
    this.chat = chat;
    this.work = work;
    this.reply = reply;
  }
}
