/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, FileChangeReader, type Message, MessageStatus } from "@noldova/teamrun.protocol";

import { PageCardComponent } from "../components/pages/page-card/page-card.component";
import { SegmentKind } from "../enums/segment-kind";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";
import { ReplyFacts } from "./reply-facts";
import type { ReplySegment } from "./reply-segment";
import { SentMessage } from "./sent-message";

export class ReplyReasons {
  private static readonly quietStatuses: ReadonlySet<MessageStatus> = new Set([MessageStatus.Pending, MessageStatus.Running, MessageStatus.Completed]);
  private static readonly changes: FileChangeReader = new FileChangeReader();
  private readonly held: WeakMap<Message, ReplyFacts> = new WeakMap();

  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService) {
  }

  public leaves(reply: Message): boolean {
    const facts = this.factsOf(reply);
    return facts.showsSomething || facts.files.some(t => this.isInOwnFolder(reply, t)) || !facts.answersChat && ReplyReasons.saysSomething(facts)
      || this.store.hasAsked(reply) || this.store.steersOf(reply.id).length > 0;
  }

  private isInOwnFolder(reply: Message, path: string): boolean {
    const folder = this.store.folderOf(reply.chatId);
    return Object.isNull(folder) || ReplyReasons.changes.isInFolder(path, folder);
  }

  private factsOf(reply: Message): ReplyFacts {
    const known = this.held.get(reply);
    if (!Object.isUndefined(known))
      return known;
    const facts = this.read(reply);
    this.held.set(reply, facts);
    return facts;
  }

  private read(reply: Message): ReplyFacts {
    const segments = this.formatter.segments(reply);
    const texts = segments.filter(t => ReplyReasons.isText(t)).map(t => t.requiredDetail);
    const writing = this.formatter.isActive(reply) ? texts.find(t => t === reply.details.at(-1)) : undefined;
    return new ReplyFacts(this.showsSomething(reply, segments), texts.filter(t => t !== writing).map(t => t.text.trim()),
      Object.isUndefined(writing) ? String.empty : writing.text.trim(), reply.isAwaited || !Object.isNull(SentMessage.returnedBy(reply)),
      ReplyReasons.changedFilesOf(reply));
  }

  private showsSomething(reply: Message, segments: readonly ReplySegment[]): boolean {
    return !ReplyReasons.quietStatuses.has(reply.status) || reply.attachments.length > 0 || this.hasNote(reply)
      || !Object.isNull(this.formatter.planOf(reply)?.text ?? null)
      || this.formatter.hasUnsent(reply, segments.flatMap(t => t.entries))
      || segments.some(t => t.kind === SegmentKind.Image || t.kind === SegmentKind.Text && !ReplyReasons.isText(t))
      || segments.some(t => t.entries.some(u =>
        !Object.isNull(PageCardComponent.stepTitleOf(u.detail.payload, u.detail.text, u.result?.text ?? null, false, false))));
  }

  private hasNote(reply: Message): boolean {
    const isActive = this.formatter.isActive(reply);
    return this.formatter.hasWrittenNote(reply.withDetails(reply.details.filter(t =>
      !this.formatter.isCompactionNote(t) && !(isActive && this.formatter.isSustainNote(t)))));
  }

  private static saysSomething(facts: ReplyFacts): boolean {
    return facts.texts.some(t => !ChatDetails.isEmptyText(t)) || !ChatDetails.startsEmptyText(facts.writing);
  }

  private static changedFilesOf(reply: Message): readonly string[] {
    return (reply.files?.filter(t => !t.commandOutput) ?? ReplyReasons.changes.editedFilesOf(reply)).map(t => t.path);
  }

  private static isText(segment: ReplySegment): boolean {
    return segment.detail?.kind === DetailKind.Text;
  }
}
