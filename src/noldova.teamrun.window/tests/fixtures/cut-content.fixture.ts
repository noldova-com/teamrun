/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import {
  Approval,
  ApprovalStatus,
  Message,
  MessageAuthor,
  type MessageDetail,
  MessageStatus,
  type WaitingMessage,
  WaitingMessagesPayload
} from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class CutContent {
  public static sequencesOf(message: Message | null | undefined): string {
    return `${String(message?.hasLaterDetails)} ${JSON.stringify(message?.details.map(t => t.sequence))}`;
  }

  public static idsOf(items: readonly (Approval | WaitingMessage)[]): string {
    return items.map(t => t.id).join(",");
  }

  public static reply(index: number, details: readonly MessageDetail[]): Message {
    return new Message(`r${String(index)}`, `c${String(index)}`, 1, MessageAuthor.Provider, null, MessageStatus.Running, details, SampleData.reply.provenance,
      SampleData.timestamp, SampleData.timestamp, null);
  }

  public static finished(id: string, sequence: number, details: readonly MessageDetail[], cut: boolean): Message {
    return new Message(id, "c1", sequence, MessageAuthor.Provider, null, MessageStatus.Completed, cut ? details.slice(0, 1) : details, SampleData.provenance,
      SampleData.timestamp, SampleData.timestamp, SampleData.timestamp, [], null, null, [], null, cut);
  }

  public static approval(id: string): Approval {
    const sample = SampleData.approval;
    return new Approval(id, sample.messageId, sample.kind, sample.nativeKind, sample.summary, null, sample.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
  }

  public static approvalsAfter(ids: readonly string[], afterId: string | null): JsonValue {
    const index = Object.isNull(afterId) ? -1 : ids.indexOf(afterId);
    return ids.slice(index + 1, index + 3).map(t => CutContent.approval(t).toJson());
  }

  public static waitingAfter(messages: readonly WaitingMessage[], afterId: string | null): JsonValue {
    const rest = new WaitingMessagesPayload("c1", messages).after(afterId).messages;
    return new WaitingMessagesPayload("c1", rest.slice(0, 1), rest.length > 1).toJson();
  }
}
