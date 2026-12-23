/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageStatus } from "@noldova/teamrun.protocol";

import { FormatterService } from "../services/formatter.service";
import { MessageHeaders } from "./message-headers";

export class ReplySection {
  private constructor(public readonly preceding: Message | null, public readonly reply: Message,
    public readonly steers: readonly Message[], public readonly end: Message | null) {
  }

  public get key(): string {
    return this.preceding?.id ?? this.reply.id;
  }

  public get prompts(): readonly Message[] {
    return Object.isNull(this.preceding) ? this.steers : [this.preceding, ...this.steers];
  }

  public static of(reply: Message, steers: readonly Message[]): readonly ReplySection[] {
    const sections: ReplySection[] = [];
    const pending: Message[] = [];
    let preceding: Message | null = null;
    let from = 0;
    let start = reply.startedAt;
    for (const steer of steers.toSorted((a, b) => FormatterService.steeredAtOf(a) - FormatterService.steeredAtOf(b))) {
      pending.push(steer);
      if (!MessageHeaders.isOwnWords(steer))
        continue;
      const at = FormatterService.steeredAtOf(steer);
      const end = new Date(at).toISOString();
      const previous = from;
      for (let next = reply.details.at(from); !Object.isUndefined(next) && Date.parse(next.createdAt) <= at; next = reply.details.at(from))
        from++;
      sections.push(new ReplySection(preceding, ReplySection.between(reply, previous, from, start, end), pending.splice(0), steer));
      preceding = steer;
      start = end;
    }
    const last = sections.length === 0 ? reply : ReplySection.between(reply, from, reply.details.length, start, null);
    return [...sections, new ReplySection(preceding, last, pending, null)];
  }

  private static between(reply: Message, from: number, to: number, start: string | null, end: string | null): Message {
    const isLast = Object.isNull(end);
    return new Message(reply.id, reply.chatId, reply.sequence, reply.author, reply.inReplyTo, isLast ? reply.status : MessageStatus.Completed,
      reply.details.slice(from, to), reply.provenance, start ?? reply.createdAt, start, end ?? reply.endedAt, reply.attachments, reply.teammateId, reply.teammateName,
      reply.mentions, reply.sender, from === 0 && reply.hasEarlierDetails, isLast ? reply.files : null, reply.isAwaited, reply.isChatStarted, reply.pictureSizes);
  }
}
