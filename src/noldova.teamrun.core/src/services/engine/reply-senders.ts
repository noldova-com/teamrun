/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import { type Message, MessageAuthor, type MessageSender, Resources as ProtocolResources, type TeammateMention } from "@noldova/teamrun.protocol";

import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { JsonObjects } from "../../models/json-objects.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { Resources } from "../../resources.js";

export class ReplySenders {
  private readonly messages: IMessagesService;

  public constructor(messages: IMessagesService) {
    this.messages = messages;
  }

  public async findAsync(item: ReplyWork, reply: Message, addressed: readonly TeammateMention[], transaction: SqlTransaction): Promise<readonly MessageSender[]> {
    const senders = [item.trigger, ...item.takenIn].map(t => t.sender).filter(t => !Object.isNull(t));
    const others = new Set<string | null>(addressed.map(t => t.teammateId).filter(t => t !== reply.teammateId && !senders.some(u => u.teammateId === t)));
    const replies = new Set(ReplySenders.sourcesOf(reply, item.trigger));
    if (others.size === 0 || replies.size === 0)
      return senders;
    const asked = await this.followAsync(replies, transaction);
    replies.add(reply.id);
    const since = [reply, ...asked].map(t => t.createdAt).reduce((t, u) => t < u ? t : u);
    const messages = [...asked, ...await this.messages.listTakenInAsync(reply.chatId, [...replies], since, transaction)];
    const isOther = (sender: MessageSender | null): sender is MessageSender => ReplySenders.isAcross(sender, reply) && others.has(sender.teammateId);
    const sequences = messages.filter(t => isOther(t.sender)).map(t => t.sequence);
    if (sequences.length === 0)
      return senders;
    const outlines = await this.messages.listOutlinesAsync(reply.chatId, Math.min(...sequences), transaction);
    for (const { sender, sequence } of messages)
      if (isOther(sender) && !outlines.some(t => t.sequence > sequence && ReplySenders.isPersonNaming(t, sender.teammateId)))
        senders.push(sender);
    return senders;
  }

  private async followAsync(replies: Set<string>, transaction: SqlTransaction): Promise<Message[]> {
    const asked: Message[] = [];
    for (const id of replies) {
      const source = await this.messages.findAsync(id, transaction);
      const trigger = await this.messages.findAsync(source?.inReplyTo ?? String.empty, transaction);
      if (Object.isNull(source) || Object.isNull(trigger))
        continue;
      asked.push(trigger);
      for (const above of ReplySenders.sourcesOf(source, trigger))
        replies.add(above);
    }
    return asked;
  }

  private static sourcesOf(reply: Message, trigger: Message): readonly string[] {
    const own = ReplySenders.payloadOf(reply, Resources.wakeSource);
    const payload = own ?? ReplySenders.payloadOf(trigger, ProtocolResources.chatWakeSource);
    if (Object.isNull(payload))
      return [];
    const starters = payload[Resources.startedByIdsField];
    return (Array.isArray(starters) ? starters : [Object.isNull(own) ? payload[Resources.wakeSourceMessageField] : trigger.id]).filter(t => Object.isString(t));
  }

  private static payloadOf(message: Message, source: string): JsonObject | null {
    return message.details.map(t => t.payload).filter(JsonObjects.is).find(t => t[ProtocolResources.sourceField] === source) ?? null;
  }

  private static isAcross(sender: MessageSender | null, reply: Message): sender is MessageSender {
    return !Object.isNull(sender) && sender.chatId !== reply.chatId;
  }

  private static isPersonNaming(message: Message, teammateId: string | null): boolean {
    return message.author === MessageAuthor.User && Object.isNull(message.sender) && message.mentions.some(t => t.teammateId === teammateId);
  }
}
