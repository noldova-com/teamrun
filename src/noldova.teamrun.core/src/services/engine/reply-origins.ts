/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type Message, MessageAuthor, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatWakeKind } from "../../enums/chat-wake-kind.js";
import { ChatWakeState } from "../../enums/chat-wake-state.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ChatWake } from "../../models/chat-wake.js";
import { JsonObjects } from "../../models/json-objects.js";
import { ReplyOrigin } from "../../models/reply-origin.js";
import { Resources } from "../../resources.js";
import type { ChatWakes } from "./chat-wakes.js";

export class ReplyOrigins {
  private readonly messages: IMessagesService;
  private readonly wakes: ChatWakes;

  public constructor(messages: IMessagesService, wakes: ChatWakes) {
    this.messages = messages;
    this.wakes = wakes;
  }

  public async findAsync(reply: Message, transaction: SqlTransaction): Promise<ReplyOrigin | null> {
    const watching: ChatWake[] = [];
    for (const state of Object.values(ChatWakeState))
      watching.push(...(await this.wakes.listAsync(state, transaction)).filter(t => t.kind === ChatWakeKind.Reply));
    if (ReplyOrigins.isCompaction(reply) || watching.some(t => t.isContinuedFrom(reply.id)))
      return null;
    let isStartedByWork = false;
    for (let current = reply; ;) {
      const asked = Object.isNull(current.inReplyTo) ? null : await this.messages.findAsync(current.inReplyTo, transaction);
      isStartedByWork ||= ReplyOrigins.isWakeOf(current, Resources.wakeSource) || !Object.isNull(asked) && ReplyOrigins.isNotice(asked);
      const above = Object.isNull(asked) || asked.author === MessageAuthor.Provider ? asked : await this.sourceOfAsync(asked, transaction);
      const watch = Object.isNull(above) ? undefined : watching.findLast(t => t.chatId !== t.watchedChatId && t.isContinuedFrom(above.id));
      if (Object.isNull(above) || !Object.isUndefined(watch))
        return isStartedByWork ? new ReplyOrigin(watch ?? null) : null;
      current = above;
    }
  }

  private async sourceOfAsync(asked: Message, transaction: SqlTransaction): Promise<Message | null> {
    const id = asked.details.map(t => t.payload).filter(JsonObjects.is).map(t => t[Resources.wakeSourceMessageField]).find(Object.isString);
    const source = Object.isUndefined(id) ? null : await this.messages.findAsync(id, transaction);
    return source?.chatId === asked.chatId ? source : null;
  }

  private static isNotice(asked: Message): boolean {
    return ReplyOrigins.isWakeOf(asked, ProtocolResources.chatWakeSource);
  }

  private static isWakeOf(message: Message, source: string): boolean {
    return message.details.some(t => JsonObjects.is(t.payload) && t.payload[ProtocolResources.sourceField] === source);
  }

  private static isCompaction(reply: Message): boolean {
    return reply.details.some(t => JsonObjects.is(t.payload) && t.payload[Resources.idleCompactionField] === true);
  }
}
