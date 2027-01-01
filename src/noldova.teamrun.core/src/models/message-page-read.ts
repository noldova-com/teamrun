/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MessageQuery } from "./message-query.js";
import { MessageReach } from "./message-reach.js";

export class MessagePageRead {
  public readonly chatId: string;
  public readonly readLength: number;
  public readonly messageLength: number;
  private readonly before: number | null;
  private readonly after: number | null;
  private readonly limit: number;

  public constructor(chatId: string, before: number | null, after: number | null, limit: number, readLength: number = Resources.messageReadLength,
    messageLength: number = ProtocolResources.messagePageLength) {
    this.chatId = chatId;
    this.before = before;
    this.after = after;
    this.limit = limit;
    this.readLength = readLength;
    this.messageLength = messageLength;
  }

  public get query(): MessageQuery {
    if (!Object.isNull(this.after))
      return MessageQuery.ofPage(Resources.selectMessagesAfterSequenceLimited, this.chatId, this.after, this.limit, this.readLength, this.messageLength);
    return MessageQuery.ofPage(Object.isNull(this.before) ? Resources.selectNewestMessagesByChat : Resources.selectMessagesBeforeSequence, this.chatId,
      this.before, this.limit, this.readLength, this.messageLength);
  }

  public get lightQuery(): MessageQuery {
    if (!Object.isNull(this.after))
      return MessageQuery.ofPage(Resources.selectLightAfterSequence, this.chatId, this.after, this.limit, this.readLength, this.messageLength);
    return MessageQuery.ofPage(Object.isNull(this.before) ? Resources.selectNewestLight : Resources.selectLightBeforeSequence, this.chatId,
      this.before, this.limit, this.readLength, this.messageLength);
  }

  public get places(): MessageQuery {
    return Object.isNull(this.after)
      ? new MessageQuery(Resources.selectMessagePlacesBefore, [this.chatId, this.before ?? Resources.maximumReplySequence, this.limit], MessageReach.none)
      : new MessageQuery(Resources.selectMessagePlacesAfter, [this.chatId, this.after, this.limit], MessageReach.none);
  }

  public queryAt(sequence: number): MessageQuery {
    return new MessageQuery(Resources.selectMessageBySequence, [this.chatId, sequence], MessageReach.ofChat(this.chatId));
  }
}
