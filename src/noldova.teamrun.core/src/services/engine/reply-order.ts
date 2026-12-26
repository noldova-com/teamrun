/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Chat, type Message, MessageAuthor, type PersonFlag, Resources as ProtocolResources, type WaitingMessage } from "@noldova/teamrun.protocol";

import type { ChatWake } from "../../models/chat-wake.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { ReplyWork } from "../../models/reply-work.js";

export class ReplyOrder {
  public static staysNext(next: ReplyWork): boolean {
    return next.isStarted || !Object.isNull(next.continued) || next.standsFor.length > 0 || ReplyOrder.isFromPerson(next.trigger);
  }

  public static isUrgent(message: Message): boolean {
    return message.details.some(t => JsonObjects.is(t.payload) && t.payload[ProtocolResources.urgentField] === true);
  }

  public static isSteered(message: Message): boolean {
    return message.details.some(t => JsonObjects.is(t.payload) && t.payload[ProtocolResources.steeredField] === true);
  }

  public static goesIntoReply(message: Message): boolean {
    return ReplyOrder.isUrgent(message) || ReplyOrder.isSteered(message);
  }

  public static firstAfterUrgent(group: readonly ReplyWork[]): ReplyWork | null {
    return group.find(t => !t.isEnded && !ReplyOrder.staysNext(t) && !ReplyOrder.isUrgent(t.trigger)) ?? null;
  }

  public static nextMessage(waiting: readonly WaitingMessage[], chat: Chat, busy: ReadonlySet<string | null>, answered: readonly PersonFlag[]): WaitingMessage | null {
    const held = new Set(busy);
    for (const message of waiting.filter(t => Object.isNull(t.failure))) {
      const addressed = ReplyOrder.addressedBy(message, chat, answered);
      if (!addressed.some(t => held.has(t)))
        return message;
      for (const id of addressed)
        held.add(id);
    }
    return null;
  }

  public static addresses(waiting: WaitingMessage, teammateId: string | null, chat: Chat, answered: readonly PersonFlag[]): boolean {
    return Object.isNull(waiting.failure) && ReplyOrder.addressedBy(waiting, chat, answered).includes(teammateId);
  }

  public static addressesOnly(waiting: WaitingMessage, teammateId: string | null, chat: Chat, answered: readonly PersonFlag[]): boolean {
    return ReplyOrder.addressedBy(waiting, chat, answered).every(t => t === teammateId);
  }

  public static sortWakes(wakes: readonly ChatWake[]): readonly ChatWake[] {
    return wakes.toSorted((t, u) => ReplyOrder.placeOf(t) - ReplyOrder.placeOf(u) || ReplyOrder.rankOf(t) - ReplyOrder.rankOf(u));
  }

  public static goesBefore(wake: ChatWake, next: ReplyWork | null): boolean {
    return Object.isNull(next) || ReplyOrder.placeOf(wake) < next.place;
  }

  public static placeOf(wake: ChatWake): number {
    return wake.place ?? 0;
  }

  public static rankOf(wake: ChatWake): number {
    return wake.rank ?? 0;
  }

  public static isFromPerson(message: Message): boolean {
    return message.author === MessageAuthor.User && message.sender?.commandLine !== false;
  }

  private static addressedBy(waiting: WaitingMessage, chat: Chat, answered: readonly PersonFlag[]): readonly (string | null)[] {
    if (!Object.isNull(chat.organizationChat))
      return [chat.organizationChat.teammateId];
    const { mentionedTeammateIds, responderTeammateId, answeredFlagIds } = waiting.message;
    const called = [...mentionedTeammateIds, ...answered.filter(t => answeredFlagIds.includes(t.id)).map(t => t.teammateId)];
    return called.length > 0 ? called : [responderTeammateId ?? String(chat.responder?.teammateId)];
  }
}
