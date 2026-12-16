/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";
import type { SteppedReply } from "./stepped-reply.js";

export class MessageReach {
  public static readonly none: MessageReach = new MessageReach(null, null, null);
  public static readonly all: MessageReach = new MessageReach(new SqlQuery(Resources.selectUnjoinedReplies), null, null);

  public readonly unjoined: SqlQuery | null;
  public readonly skipsUnreadable: boolean;
  private readonly messageIds: readonly string[] | null;
  private readonly chatId: string | null;

  private constructor(unjoined: SqlQuery | null, messageIds: readonly string[] | null, chatId: string | null, skipsUnreadable: boolean = false) {
    this.unjoined = unjoined;
    this.skipsUnreadable = skipsUnreadable;
    this.messageIds = messageIds;
    this.chatId = chatId;
  }

  public static ofChat(chatId: string): MessageReach {
    return new MessageReach(new SqlQuery(Resources.selectUnjoinedRepliesByChat, [chatId]), null, chatId);
  }

  public static ofMessage(messageId: string): MessageReach {
    return new MessageReach(new SqlQuery(Resources.selectUnjoinedReplyById, [messageId]), [messageId], null);
  }

  public static ofReadable(messageIds: readonly string[]): MessageReach {
    return new MessageReach(new SqlQuery(Resources.selectUnjoinedRepliesByIds, [JSON.stringify(messageIds)]), messageIds, null, true);
  }

  public without(skipped: readonly string[]): MessageReach {
    return new MessageReach(this.unjoined, this.messageIds?.filter(t => !skipped.includes(t)) ?? null, this.chatId, this.skipsUnreadable);
  }

  public includes(reply: SteppedReply): boolean {
    return !Object.isNull(this.unjoined) && (Object.isNull(this.messageIds) || this.messageIds.includes(reply.messageId))
      && (Object.isNull(this.chatId) || this.chatId === reply.chatId);
  }
}
