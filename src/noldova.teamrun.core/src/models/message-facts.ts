/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  DetailKind,
  type Message,
  MessageAuthor,
  type MessageDetail,
  MessageStatus,
  Resources as ProtocolResources,
  SubAgentStatus
} from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class MessageFacts {
  private static readonly open: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];

  public readonly messageId: string;
  public readonly chatId: string;
  public readonly sequence: number;
  public readonly teammateId: string | null;
  public readonly endedAt: string | null;
  public readonly isFinished: number;
  public readonly hasUsage: number;
  public readonly hasAttachments: number;
  public readonly hasPlan: number;
  public readonly hasSubAgent: number;
  public readonly hasRunningSubAgent: number;
  public readonly hasWrites: number;
  public readonly isOpen: boolean;
  public readonly text: string | null;

  public constructor(message: Message) {
    const isFinished = message.status === MessageStatus.Completed && message.author === MessageAuthor.Provider;
    const hasUsage = !Object.isNull(message.provenance) && !Object.isNull(message.provenance.usage);
    this.messageId = message.id;
    this.chatId = message.chatId;
    this.sequence = message.sequence;
    this.teammateId = isFinished || hasUsage ? message.teammateId : null;
    this.endedAt = isFinished ? message.endedAt : null;
    this.isFinished = Number(isFinished);
    this.hasUsage = Number(hasUsage);
    this.hasAttachments = Number(message.attachments.length > 0);
    this.hasPlan = Number(message.details.some(t => t.kind === DetailKind.Plan));
    this.hasSubAgent = Number(message.details.some(t => t.kind === DetailKind.SubAgent));
    this.hasRunningSubAgent = Number(message.details.some(t => MessageFacts.runsSubAgent(t)));
    this.hasWrites = Number(message.details.some(t => MessageFacts.writes(t.payload)));
    this.isOpen = MessageFacts.open.includes(message.status);
    this.text = this.isOpen ? null : MessageFacts.textOf(message.details);
  }

  public get values(): readonly (string | number | null)[] {
    return [this.messageId, this.chatId, this.sequence, this.teammateId, this.endedAt, this.isFinished, this.hasUsage, this.hasAttachments, this.hasPlan,
      this.hasSubAgent, this.hasRunningSubAgent, this.hasWrites];
  }

  private static textOf(details: readonly MessageDetail[]): string | null {
    const texts = details.filter(t => t.kind === DetailKind.Text).map(t => t.text);
    return texts.length === 0 ? null : texts.join(Resources.space);
  }

  private static runsSubAgent(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.SubAgent && MessageFacts.isJsonObject(detail.payload)
      && detail.payload[ProtocolResources.statusField] === SubAgentStatus.Running;
  }

  private static writes(payload: JsonValue): boolean {
    if (!MessageFacts.isJsonObject(payload))
      return false;
    if (Array.isArray(payload[ProtocolResources.changesField]))
      return true;
    const input = payload[ProtocolResources.inputField];
    return MessageFacts.isJsonObject(input)
      && (Object.isString(input[ProtocolResources.filePathField]) || Object.isString(input[ProtocolResources.notebookPathField]));
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
