/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

export class LastReply {
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly sequence: number;

  public constructor(chatId: string, teammateId: string | null, sequence: number) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.sequence = sequence;
  }

  public static ofMessage(message: Message): LastReply | null {
    return message.author === MessageAuthor.Provider ? new LastReply(message.chatId, message.teammateId, message.sequence) : null;
  }

  public static merge(all: readonly LastReply[], next: LastReply | null): readonly LastReply[] {
    if (Object.isNull(next))
      return all;
    const same = all.find(t => t.chatId === next.chatId && t.teammateId === next.teammateId);
    return !Object.isUndefined(same) && same.sequence >= next.sequence ? all : [...all.filter(t => t !== same), next];
  }
}
