/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessagePageParams,
  MessageStatus,
  ObservedSettings,
  PlanStepStatus,
  Provenance,
  ReplyPanel,
  RequestedSettings
} from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class PlanReplies {
  private readonly host: CoreHost;

  public constructor(host: CoreHost) {
    this.host = host;
  }

  public static plan(sequence: number, text: string, approved: boolean = false): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Plan, "plan", { steps: [], explanation: null, text, ...approved ? { approved: true } : {} }, "t");
  }

  public static checklist(sequence: number, statuses: readonly PlanStepStatus[]): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Plan, "plan", { steps: statuses.map((t, i) => ({ text: `Step ${i + 1}`, status: t, activeText: null })), explanation: null },
      "t");
  }

  public static reply(chatId: string, sequence: number, status: MessageStatus, details: readonly MessageDetail[], teammateId: string | null = `teammate-${sequence}`,
    providerId: string | null = null): Message {
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, status, details,
      new Provenance(providerId, new RequestedSettings("fake", null, null, null, null, true), new ObservedSettings(null, null, null, null), null, false),
      "t", "t", status === MessageStatus.Running ? null : "t2", [], teammateId, teammateId);
  }

  public async idsAsync(chatId: string): Promise<string> {
    return (await this.host.messages.replyPageAsync(new MessagePageParams(chatId, null, null, 50), ReplyPanel.Plan)).replies.map(t => t.preview.id).join(",");
  }

  public async clearedAsync(messageId: string): Promise<boolean | null> {
    return (await this.host.messages.findSummaryAsync(messageId))?.planCleared ?? null;
  }

  public async supersededAsync(messageId: string): Promise<boolean | null> {
    return (await this.host.messages.findSummaryAsync(messageId))?.planSuperseded ?? null;
  }

  public async clearedChatsAsync(keptChatId: string): Promise<string> {
    return (await this.host.context.database.connection.queryAsync(new SqlQuery("SELECT chatId FROM clearedPlans ORDER BY chatId", [])))
      .map(t => t.readString("chatId") === keptChatId ? "kept" : "deleted").join(",");
  }
}
