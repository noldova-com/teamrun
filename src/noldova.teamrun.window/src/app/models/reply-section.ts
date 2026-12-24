/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type BackgroundTask, Message, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { FormatterService } from "../services/formatter.service";
import { MessageHeaders } from "./message-headers";

export class ReplySection {
  private constructor(public readonly source: Message, public readonly preceding: Message | null, public readonly reply: Message,
    public readonly steers: readonly Message[], public readonly end: Message | null) {
  }

  public get key(): string {
    return this.preceding?.id ?? this.reply.id;
  }

  public get prompts(): readonly Message[] {
    return Object.isNull(this.preceding) ? this.steers : [this.preceding, ...this.steers];
  }

  public includesTask(task: BackgroundTask): boolean {
    return task.messageId !== this.reply.id || this.containsTime(Date.parse(task.startedAt));
  }

  public containsTime(at: number): boolean {
    return (Object.isNull(this.preceding) || FormatterService.steeredAtOf(this.preceding) < at)
      && (Object.isNull(this.end) || at <= FormatterService.steeredAtOf(this.end));
  }

  public static of(reply: Message, steers: readonly Message[]): readonly ReplySection[] {
    const sections: ReplySection[] = [];
    const pending: Message[] = [];
    let preceding: Message | null = null;
    const ordered = steers.toSorted((a, b) => FormatterService.steeredAtOf(a) - FormatterService.steeredAtOf(b));
    const groups = ReplySection.detailsOf(reply, ordered.filter(t => MessageHeaders.isOwnWords(t)));
    let start = reply.startedAt;
    for (const steer of ordered) {
      pending.push(steer);
      if (!MessageHeaders.isOwnWords(steer))
        continue;
      const at = FormatterService.steeredAtOf(steer);
      const end = new Date(at).toISOString();
      const part = ReplySection.between(reply, groups[sections.length] ?? [], start, end, sections.length === 0);
      sections.push(new ReplySection(reply, preceding, part, pending.splice(0), steer));
      preceding = steer;
      start = end;
    }
    const last = sections.length === 0 ? reply : ReplySection.between(reply, groups[sections.length] ?? [], start, null, false);
    return [...sections, new ReplySection(reply, preceding, last, pending, null)];
  }

  public static receivedIn(part: Message, steers: readonly Message[]): readonly Message[] {
    const own = steers.filter(t => MessageHeaders.isOwnWords(t)).map(t => FormatterService.steeredAtOf(t)).sort((a, b) => a - b);
    const end = own.find(t => new Date(t).toISOString() === part.endedAt) ?? Number.POSITIVE_INFINITY;
    const start = own.findLast(t => t < end) ?? Number.NEGATIVE_INFINITY;
    return steers.filter(t => !FormatterService.isPersonsSteer(t) && FormatterService.steeredAtOf(t) > start && FormatterService.steeredAtOf(t) <= end);
  }

  private static detailsOf(reply: Message, steers: readonly Message[]): readonly MessageDetail[][] {
    let current: MessageDetail[] = [];
    const groups = [current];
    if (steers.length === 0)
      return groups;
    const parents = new Map<number, MessageDetail[]>();
    const calls = new Map<string, MessageDetail[]>();
    for (const detail of reply.details) {
      let boundary = steers.at(groups.length - 1);
      while (!Object.isUndefined(boundary) && Date.parse(detail.createdAt) > FormatterService.steeredAtOf(boundary)) {
        current = [];
        groups.push(current);
        boundary = steers.at(groups.length - 1);
      }
      const parent = Object.isNull(detail.parentSequence) ? undefined : parents.get(detail.parentSequence);
      const id = FormatterService.toolUseIdOf(detail);
      const owner = parent ?? (Object.isNull(id) ? undefined : calls.get(id)) ?? current;
      owner.push(detail);
      parents.set(detail.sequence, owner);
      if (!Object.isNull(id))
        calls.set(id, owner);
    }
    return groups;
  }

  private static between(reply: Message, details: readonly MessageDetail[], start: string | null, end: string | null, isFirst: boolean): Message {
    const isLast = Object.isNull(end);
    return new Message(reply.id, reply.chatId, reply.sequence, reply.author, reply.inReplyTo, isLast ? reply.status : MessageStatus.Completed,
      details, reply.provenance, start ?? reply.createdAt, start, end ?? reply.endedAt, reply.attachments, reply.teammateId, reply.teammateName,
      reply.mentions, reply.sender, isFirst && reply.hasEarlierDetails, isLast ? reply.files : null, reply.isAwaited, reply.isChatStarted, reply.pictureSizes);
  }
}
