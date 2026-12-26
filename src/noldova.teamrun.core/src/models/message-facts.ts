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
import { WrittenFolders } from "./written-folders.js";

export class MessageFacts {
  private static readonly open: readonly MessageStatus[] = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval];

  private static readonly noAnswers: string = MessageFacts.formatAnswers(false, false, false, false, null);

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
  public readonly writtenFolders: string | null;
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
    this.hasRunningSubAgent = Number(MessageFacts.runsHelper(message));
    this.hasWrites = Number(message.details.some(t => MessageFacts.writes(t.payload)));
    this.writtenFolders = this.hasWrites === 0 || message.details.some(t => t.isUnreadable) ? null : WrittenFolders.formatOf(message.details);
    this.isOpen = MessageFacts.isOpenStatus(message.status);
    this.text = this.isOpen ? null : MessageFacts.textOf(message.details);
  }

  public get values(): readonly (string | number | null)[] {
    return [this.messageId, this.chatId, this.sequence, this.teammateId, this.endedAt, this.isFinished, this.hasUsage, this.hasAttachments, this.hasPlan,
      this.hasSubAgent, this.hasRunningSubAgent, this.hasWrites, this.writtenFolders];
  }

  public static isOpenStatus(status: MessageStatus): boolean {
    return MessageFacts.open.includes(status);
  }

  public static tellsSame(before: MessageDetail | undefined, after: MessageDetail): boolean {
    return (Object.isUndefined(before) ? MessageFacts.noAnswers : MessageFacts.answersOf(before)) === MessageFacts.answersOf(after);
  }

  public static runsHelper(message: Message): boolean {
    return message.details.some(t => MessageFacts.runsSubAgent(t));
  }

  public static isPlain(detail: MessageDetail): boolean {
    return detail.kind !== DetailKind.Text && detail.kind !== DetailKind.Plan && !MessageFacts.writes(detail.payload);
  }

  private static answersOf(detail: MessageDetail): string {
    const hasWrites = MessageFacts.writes(detail.payload);
    return MessageFacts.formatAnswers(detail.kind === DetailKind.Plan, detail.kind === DetailKind.SubAgent, MessageFacts.runsSubAgent(detail), hasWrites,
      hasWrites ? WrittenFolders.formatOf([detail]) : null);
  }

  private static formatAnswers(...answers: readonly (boolean | string | null)[]): string {
    return answers.join();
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
