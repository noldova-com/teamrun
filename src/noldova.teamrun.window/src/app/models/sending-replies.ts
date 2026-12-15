/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, FileChangeReader, type Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PageCardComponent } from "../components/pages/page-card/page-card.component";
import { SegmentKind } from "../enums/segment-kind";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";
import type { ReplySegment } from "./reply-segment";
import { SendingReply } from "./sending-reply";
import { SentMessage } from "./sent-message";

export class SendingReplies {
  private readonly held: WeakMap<Message, SendingReply | null> = new WeakMap();

  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService,
    private readonly isBusy: (reply: Message) => boolean) {
  }

  public sentCountOf(reply: Message): number {
    const sending = this.sendingOf(reply);
    return Object.isNull(sending) || !ChatDetails.isEmptyText(sending.text) || this.store.pendingApprovalsOf(reply.id).length > 0
      || this.store.steersOf(reply.id).length > 0 || this.isBusy(reply) ? 0 : sending.count;
  }

  private sendingOf(reply: Message): SendingReply | null {
    const known = this.held.get(reply);
    if (!Object.isUndefined(known))
      return known;
    const sending = this.isPlain(reply) ? this.read(reply) : null;
    this.held.set(reply, sending);
    return sending;
  }

  private read(reply: Message): SendingReply | null {
    const segments = this.formatter.segments(reply);
    const entries = segments.flatMap(t => t.entries);
    const called = entries.filter(t => !Object.isNull(SentMessage.of(t))).length;
    const sent = this.formatter.sentOf(reply, entries).length;
    const returned = SentMessage.returnedBy(reply);
    const count = sent + (Object.isNull(returned) ? 0 : 1);
    if (count === 0 || sent < called || !segments.every(t => SendingReplies.isStepOrText(t))
      || entries.some(t => !Object.isNull(PageCardComponent.stepTitleOf(t.detail.payload, t.detail.text, t.result?.text ?? null, false, false))))
      return null;
    const texts = segments.filter(t => t.kind === SegmentKind.Text && t.key !== returned?.sequence).map(t => t.requiredDetail.text);
    return new SendingReply(count, texts.join(Resources.paragraphSeparator).trim());
  }

  private isPlain(reply: Message): boolean {
    return reply.author === MessageAuthor.Provider && reply.status === MessageStatus.Completed && !reply.hasEarlierDetails && reply.attachments.length === 0
      && !this.formatter.canStop(reply) && !this.formatter.hasWrittenNote(reply) && new FileChangeReader().editedFilesOf(reply).length === 0
      && this.formatter.changesNotesOf(reply).length === 0 && !this.formatter.showsTooLargeNote(reply);
  }

  private static isStepOrText(segment: ReplySegment): boolean {
    return segment.kind === SegmentKind.Activity || segment.detail?.kind === DetailKind.Text && !segment.detail.isPartial;
  }
}
