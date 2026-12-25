/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { PlanReplies } from "./plan-replies.fixture.js";

export class LightReply {
  public static readonly answer: JsonObject = { replyTo: new MessageSender("c2", "bob", "Bob").toJson() };
  public static readonly longText: string = "A long answer. ".repeat(80);

  public readonly details: readonly MessageDetail[];
  public readonly facts: JsonObject;
  public readonly status: MessageStatus;

  public constructor(details: readonly MessageDetail[], facts: JsonObject = {}, status: MessageStatus = MessageStatus.Completed) {
    this.details = details;
    this.facts = facts;
    this.status = status;
  }

  public static step(sequence: number, kind: DetailKind, payload: JsonValue = null, parentSequence: number | null = null, text: string = "Step"): MessageDetail {
    return new MessageDetail(sequence, kind, text, payload, "t", parentSequence);
  }

  public static ran(text: string, payload: JsonValue = null): readonly MessageDetail[] {
    return [LightReply.step(0, DetailKind.Command), LightReply.step(1, DetailKind.Command), LightReply.step(2, DetailKind.Text, payload, null, text)];
  }

  public static asked(chatId: string, sequence: number, sender: MessageSender | null, details: readonly MessageDetail[] = []): Message {
    return new Message(`${chatId}-${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [LightReply.step(0, DetailKind.Text, null, null, "Go."), ...details], null, "t", null, "t", [], null, null, [], sender);
  }

  public static shownOf(message: Message): string {
    return `${message.details.map(t => t.sequence).join(",")}${message.hasEarlierDetails ? "+" : String.empty}`;
  }

  public messageOf(chatId: string, sequence: number): Message {
    return Message.fromJson({ ...PlanReplies.reply(chatId, sequence, this.status, this.details).toJson(), id: `${chatId}-${sequence}`, ...this.facts });
  }
}
