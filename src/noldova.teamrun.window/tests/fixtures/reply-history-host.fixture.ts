/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, EventName, Message, MessageDetail, MessageIdParams, MessageStatus, MethodName, Provenance, ReplyPage, ReplySummary } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { ReplyHistoryService } from "../../src/app/services/reply-history.service";
import { Resources } from "../../src/resources";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class ReplyHistoryHost {
  public readonly context: FakeWindowPartContext;
  public readonly store: ChatStoreService;
  public readonly clock: FakeClock = new FakeClock(Date.parse(SampleData.timestamp));
  public replies: Message[];

  public constructor(replies: Message[]) {
    this.replies = replies;
    this.context = SampleData.createContext()
      .answer(MethodName.MessageActivityPage, () => this.page())
      .answer(MethodName.MessageSummary, t => {
        const found = this.replies.find(u => u.id === MessageIdParams.fromJson(t).messageId);
        return Object.isUndefined(found) ? null : ReplyHistoryHost.summary(found);
      });
    this.store = new ChatStoreService(this.context);
  }

  public static command(sequence: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Command, "> ls\nout", { tool: "Bash", toolUseId: `t${sequence}` }, SampleData.timestamp);
  }

  public static reply(id: string, sequence: number, text: string = "> ls\nout"): Message {
    return SampleData.withStatus(new Message(id, "c1", sequence, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Command, text, { tool: "Bash", toolUseId: "t0" }, SampleData.timestamp)]);
  }

  public static planned(id: string, sequence: number, status: MessageStatus, approved: boolean = false, teammateId: string | null = null,
    providerId: string | null = SampleData.provenance.providerId): Message {
    const plan = new MessageDetail(0, DetailKind.Plan, "plan", { steps: [], explanation: null, text: "# Plan", approved }, SampleData.timestamp);
    const provenance = new Provenance(providerId, SampleData.provenance.requested, SampleData.provenance.observed, SampleData.provenance.nativeSessionId, false);
    const running = new Message(id, "c1", sequence, SampleData.reply.author, null, MessageStatus.Running, [plan], provenance, SampleData.timestamp,
      SampleData.timestamp, null);
    const ended = status === MessageStatus.Running ? running : SampleData.withStatus(running, status);
    return new Message(id, "c1", sequence, ended.author, null, status, ended.details, ended.provenance, ended.createdAt, ended.startedAt, ended.endedAt, [], teammateId,
      teammateId);
  }

  public static summary(message: Message): JsonValue {
    return ReplySummary.fromMessage(message).toJson();
  }

  public static idsOf(history: ReplyHistoryService): string[] {
    return history.source()?.items.map(t => t.preview.id) ?? [];
  }

  public static plansIn(history: ReplyHistoryService): string[] {
    return history.source()?.items.map(t => `${t.preview.id}:${String(history.isFinishedPlan(t))}`) ?? [];
  }

  public static async settleAsync(): Promise<void> {
    for (let turn = 0; turn < 20; turn++)
      await Promise.resolve();
  }

  public page(hasEarlier: boolean = false, hasUnreadable: boolean = false): JsonValue {
    return new ReplyPage(this.replies.map(t => ReplySummary.fromMessage(t)).toSorted((a, b) => b.preview.sequence - a.preview.sequence), hasEarlier, false, false,
      hasUnreadable).toJson();
  }

  public async waitAsync(milliseconds: number): Promise<void> {
    this.clock.advance(milliseconds);
    await ReplyHistoryHost.settleAsync();
  }

  public async touchAsync(message: Message): Promise<void> {
    this.context.emit(EventName.MessageUpdated, message.toJson());
    await this.waitAsync(Resources.replyRefreshDelay);
  }
}
