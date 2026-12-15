/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type Message, MessageAuthor, MessagePage, MessagePageParams, ReplyStartReader } from "@noldova/teamrun.protocol";

export class ListedPages {
  private static readonly starts: ReplyStartReader = new ReplyStartReader();
  private readonly messages: () => readonly Message[];
  private readonly asked: ReadonlySet<string>;

  public constructor(messages: () => readonly Message[], asked: ReadonlySet<string> = new Set()) {
    this.messages = messages;
    this.asked = asked;
  }

  public pageOf(parameters: JsonValue): JsonValue {
    const params = MessagePageParams.fromJson(parameters);
    const before = params.beforeSequence;
    const after = params.afterSequence;
    const listed = this.messages().filter(t => t.chatId === params.chatId);
    const slice = !Object.isNull(before) ? listed.filter(t => t.sequence < before).slice(-params.limit)
      : !Object.isNull(after) ? listed.filter(t => t.sequence > after).slice(0, params.limit) : listed.slice(-params.limit);
    const first = slice[0];
    const last = slice.at(-1);

    const byId = new Map(listed.map(t => [t.id, t]));
    const replies = slice.filter(t => t.author === MessageAuthor.Provider);
    return new MessagePage(slice, !Object.isUndefined(first) && first.sequence > 0, !Object.isUndefined(last) && last.sequence < listed.length - 1,
      listed.length, replies.filter(t => this.asked.has(t.id)).map(t => t.id),
      replies.filter(t => ListedPages.isChatStarted(t, byId)).map(t => t.id)).toJson();
  }

  private static isChatStarted(reply: Message, byId: ReadonlyMap<string, Message>): boolean {
    const id = ListedPages.starts.sourceIdOf(reply);
    const source = Object.isNull(id) ? undefined : byId.get(id);
    return !Object.isUndefined(source) && (ListedPages.starts.isFromAnotherChat(source) || ListedPages.isChatStarted(source, byId));
  }
}
