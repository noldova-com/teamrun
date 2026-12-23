/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "@noldova/teamrun.core";

export class FollowedReply {
  public readonly chatId: string;
  public readonly id: string;
  public readonly listener: ITurnListener;
  public readonly stops: string[] = [];

  public constructor(chatId: string, id: string, listener: ITurnListener) {
    this.chatId = chatId;
    this.id = id;
    this.listener = listener;
  }
}
