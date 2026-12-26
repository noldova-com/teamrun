/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import {
  DetailKind, MentionResolver, type Message, MessageAuthor, MessageSender, MessageSendResult, MessageStatus,
  Resources as ProtocolResources, type Teammate, TeammateMention
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ActivityEntry } from "./activity-entry";
import { StepRoster } from "./step-roster";

export class SentMessage {
  public readonly sequence: number;
  public readonly chatId: string | null;
  public readonly teammateId: string | null;
  public readonly names: readonly string[];
  public readonly teammateIds: readonly string[];
  public readonly text: string;
  public readonly isReply: boolean;
  public readonly isReport: boolean;
  public readonly organizationId: string | null;
  public readonly resolvedOrganizationId: string | null;
  public readonly destination: string;
  private readonly target: string | null;

  public constructor(sequence: number, chatId: string | null, teammateId: string | null, names: readonly string[], teammateIds: readonly string[],
    text: string, isReply: boolean = false, isReport: boolean = false, organizationId: string | null = null, resolvedOrganizationId: string | null = null) {
    this.sequence = sequence;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.names = names;
    this.teammateIds = teammateIds;
    this.text = text;
    this.isReply = isReply;
    this.isReport = isReport;
    this.organizationId = organizationId;
    this.resolvedOrganizationId = resolvedOrganizationId;
    this.target = isReport ? teammateId : chatId;
    this.destination = isReport ? Resources.formatSentReportDestination(teammateId ?? String.empty, organizationId ?? String.empty)
      : Resources.formatSentChatDestination(chatId ?? String.empty);
  }

  public recipientsIn(teammates: readonly Teammate[]): readonly string[] {
    const reported = teammates.find(t => t.id === this.teammateId)?.name;
    return this.names.length > 0 || Object.isUndefined(reported) ? this.names : [reported];
  }

  public static recipientsOf(sent: readonly SentMessage[], teammates: readonly Teammate[]): readonly string[] {
    const names = [...new Set(sent.flatMap(t => t.recipientsIn(teammates)))];
    return names.length === 0 ? [Resources.sentTeammateName] : names;
  }

  public addressedIn(roster: StepRoster): readonly string[] {
    const addressed = this.addressedOf(roster);
    return addressed.length > 0 ? addressed.map(t => t.name) : roster.teammates.filter(t => t.id === this.teammateId).map(t => t.name);
  }

  private addressedOf(roster: StepRoster): readonly TeammateMention[] {
    return MentionResolver.resolveAddressed(this.text, roster.teammates.map(t => new TeammateMention(t.id, t.name))).filter(t => t.teammateId !== roster.senderId);
  }

  public isSameAs(other: SentMessage): boolean {
    return other.destination === this.destination && other.text === this.text;
  }

  public redoes(failed: SentMessage, roster: StepRoster): boolean {
    if (this.sequence <= failed.sequence || this.isReport !== failed.isReport
      || this.isReport && (Object.isNull(failed.organizationId) || failed.organizationId !== this.resolvedOrganizationId))
      return false;
    if (!Object.isNull(failed.target))
      return failed.target === this.target;
    const addressed = failed.addressedOf(roster);
    return addressed.length > 0 && addressed.every(t => this.reaches(t.teammateId));
  }

  private reaches(teammateId: string): boolean {
    return this.isReport ? this.teammateId === teammateId : this.teammateIds.includes(teammateId);
  }

  public unsentTo(teammates: readonly Teammate[], senderId: string | null): readonly string[] {
    const named = this.addressedIn(new StepRoster(teammates, senderId));
    const written = Resources.leadingMentionPattern.exec(this.text)?.[1];
    return named.length > 0 || Object.isUndefined(written) ? named : [written];
  }

  public static returnedBy(message: Message): SentMessage | null {
    if (message.author !== MessageAuthor.Provider || message.status !== MessageStatus.Completed)
      return null;
    const answer = message.details.findLast(t => t.kind === DetailKind.Text);
    if (Object.isUndefined(answer))
      return null;
    const fields = SentMessage.readerOf(answer.payload);
    if (Object.isNull(fields) || !fields.hasField(ProtocolResources.replyToField))
      return null;
    try {
      const sender = MessageSender.fromJson(fields.readValue(ProtocolResources.replyToField));
      return new SentMessage(answer.sequence, sender.chatId, sender.teammateId, [sender.name], [], answer.text, true);
    }
    catch (error) {
      if (!(error instanceof JsonException || error instanceof ArgumentException))
        throw error;
      return null;
    }
  }

  public static staysInLine(message: Message): boolean {
    const words = message.details.findLast(t => t.kind === DetailKind.Text)?.text;
    return message.isChatStarted && !Object.isNull(message.endedAt)
      && (message.isAwaited || String.isNullOrWhitespace(words) || !Object.isNull(SentMessage.returnedBy(message)));
  }

  public static of(entry: ActivityEntry): SentMessage | null {
    const payload = entry.detail.payload;
    if (!SentMessage.isJsonObject(payload))
      return null;
    const tool = payload[ProtocolResources.servedToolField];
    if (tool !== Resources.sentSendTool && tool !== Resources.sentReportTool)
      return null;
    const input = SentMessage.readerOf(payload[ProtocolResources.servedInputField] ?? null);
    if (Object.isNull(input))
      return null;
    const text = SentMessage.fieldOf(input, Resources.sentTextField);
    if (!Object.isString(text))
      return null;
    const outer = SentMessage.parsed(SentMessage.resultTextOf(entry));
    const result = Object.isNull(outer) ? null : SentMessage.resultOf(outer);
    const chatId = SentMessage.fieldOf(input, Resources.sentChatIdField);
    const teammateId = SentMessage.fieldOf(input, Resources.sentTeammateIdField);
    const isReport = tool === Resources.sentReportTool;
    const organizationId = SentMessage.fieldOf(input, Resources.sentOrganizationIdField);
    const resolved = Object.isNull(result) || Object.isNull(outer) ? null : SentMessage.fieldOf(outer, ProtocolResources.organizationIdField);
    return new SentMessage(entry.detail.sequence, result?.sent.chatId ?? (Object.isString(chatId) ? chatId : null),
      Object.isString(teammateId) ? teammateId : null, Object.isNull(result) ? [] : SentMessage.namesOf(result),
      Object.isNull(result) ? [] : SentMessage.teammateIdsOf(result), text, false, isReport, isReport && Object.isString(organizationId) ? organizationId : null,
      isReport && Object.isString(resolved) ? resolved : null);
  }

  private static namesOf(result: MessageSendResult): readonly string[] {
    const replied = result.replies.flatMap(t => Object.isNull(t.teammateName) ? [] : [t.teammateName]);
    return [...new Set([...SentMessage.addressedOf(result).map(t => t.name), ...replied])];
  }

  private static teammateIdsOf(result: MessageSendResult): readonly string[] {
    const replied = result.replies.flatMap(t => Object.isNull(t.teammateId) ? [] : [t.teammateId]);
    return [...new Set([...SentMessage.addressedOf(result).map(t => t.teammateId), ...replied])];
  }

  private static addressedOf(result: MessageSendResult): readonly TeammateMention[] {
    const addressed = result.addressedTeammateIds;
    return Object.isNull(addressed) ? result.sent.mentions : result.sent.mentions.filter(t => addressed.includes(t.teammateId));
  }

  private static resultTextOf(entry: ActivityEntry): string {
    if (!Object.isNull(entry.result))
      return entry.result.text;
    const output = SentMessage.readerOf(entry.detail.payload)?.toJson()[ProtocolResources.outputField];
    if (Object.isString(output))
      return output;
    const text = entry.detail.text;
    return text.slice(text.indexOf(Resources.lineSeparator) + 1);
  }

  private static parsed(text: string): JsonReader | null {
    try {
      return JsonReader.parse(text);
    }
    catch (error) {
      if (!(error instanceof JsonException))
        throw error;
      return null;
    }
  }

  private static resultOf(outer: JsonReader): MessageSendResult | null {
    try {
      const inner = outer.readObject(Resources.sentResultField);
      return MessageSendResult.fromJson(inner.hasField(Resources.sentResultField) ? inner.toJson() : outer.toJson());
    }
    catch (error) {
      if (!(error instanceof JsonException || error instanceof ArgumentException))
        throw error;
      return null;
    }
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isPlainObject(value);
  }

  private static readerOf(value: JsonValue): JsonReader | null {
    return SentMessage.isJsonObject(value) ? JsonReader.fromValue(value) : null;
  }

  private static fieldOf(reader: JsonReader, name: string): JsonValue {
    return reader.hasField(name) ? reader.readValue(name) : null;
  }
}
