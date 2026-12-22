/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MessageQuery } from "./message-query.js";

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
      return this.queryOf(Resources.selectMessagesAfterSequenceLimited, this.after);
    return this.queryOf(Object.isNull(this.before) ? Resources.selectNewestMessagesByChat : Resources.selectMessagesBeforeSequence, this.before);
  }

  public get places(): SqlQuery {
    return Object.isNull(this.after)
      ? new SqlQuery(Resources.selectMessagePlacesBefore, [this.chatId, this.before ?? Resources.maximumReplySequence, this.limit])
      : new SqlQuery(Resources.selectMessagePlacesAfter, [this.chatId, this.after, this.limit]);
  }

  private queryOf(statement: string, sequence: number | null): MessageQuery {
    return MessageQuery.ofPage(statement, this.chatId, sequence, this.limit, this.readLength, this.messageLength);
  }
}
