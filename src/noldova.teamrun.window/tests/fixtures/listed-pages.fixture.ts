/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type Message, MessageAuthor, MessageIdParams, MessagePage, MessagePageParams, ReplySummary } from "@noldova/teamrun.protocol";

import { Resources } from "../../src/resources";

export class ListedPages {
  public static readonly fewestAbove: number = 10;
  private readonly messages: () => readonly Message[];
  private readonly asked: ReadonlySet<string>;

  public constructor(messages: () => readonly Message[], asked: ReadonlySet<string> = new Set()) {
    this.messages = messages;
    this.asked = asked;
  }

  public summaryOf(parameters: JsonValue): JsonValue {
    const { messageId } = MessageIdParams.fromJson(parameters);
    const message = this.messages().find(t => t.id === messageId);
    return Object.isUndefined(message) ? null : ReplySummary.fromMessage(message).toJson();
  }

  public pageOf(parameters: JsonValue): JsonValue {
    const params = MessagePageParams.fromJson(parameters);
    const before = params.beforeSequence;
    const after = params.afterSequence;
    const limit = params.foldsReplies && (Object.isNull(before) || params.isAround) ? Math.min(params.limit, Resources.messagePageSize) : params.limit;
    const listed = this.messages().filter(t => t.chatId === params.chatId);
    const slice = !Object.isNull(before) && !Object.isNull(after)
      ? [...listed.filter(t => t.sequence < before).slice(-ListedPages.fewestAbove), ...listed.filter(t => t.sequence > after).slice(0, limit)]
      : !Object.isNull(before) ? listed.filter(t => t.sequence < before).slice(-limit)
      : !Object.isNull(after) ? listed.filter(t => t.sequence > after).slice(0, limit) : listed.slice(-limit);
    const first = slice[0];
    const last = slice.at(-1);

    return new MessagePage(slice, !Object.isUndefined(first) && first.sequence > 0, !Object.isUndefined(last) && last.sequence < listed.length - 1,
      listed.length, slice.filter(t => t.author === MessageAuthor.Provider && this.asked.has(t.id)).map(t => t.id)).toJson();
  }
}
