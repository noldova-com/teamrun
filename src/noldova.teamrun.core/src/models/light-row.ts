/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  DetailKind, FileChangeReader, type Message, MessageAuthor, MessageStatus, Resources as ProtocolResources, StepShortener
} from "@noldova/teamrun.protocol";

import type { ILightRow } from "../interfaces/i-light-row.js";
import { Resources } from "../resources.js";
import { ExpandedRecord } from "./expanded-record.js";
import { ReplyCalls } from "./reply-calls.js";

export class LightRow implements ILightRow {
  private static readonly STEP_KINDS: readonly DetailKind[] = [DetailKind.Command, DetailKind.FileChange, DetailKind.SubAgent];
  private static readonly QUIET_STATUSES: readonly MessageStatus[] = [MessageStatus.Completed, MessageStatus.Moved, MessageStatus.Cancelled];
  private static readonly WAKE_SOURCES: readonly string[] = [ProtocolResources.wakeSource, ProtocolResources.wakeReceivedSource];
  private static readonly changes: FileChangeReader = new FileChangeReader();

  public readonly id: string;
  public readonly sequence: number;
  public readonly isFolded: boolean;
  public readonly closesLine: boolean;
  public readonly closesLineShown: boolean;
  public readonly length: number;
  public readonly height: number;
  public readonly whole: DataRecord;
  public readonly isCopied: boolean = false;
  private readonly record: DataRecord;
  private readonly message: JsonObject;
  private readonly details: readonly JsonObject[];
  private readonly isWhole: boolean;
  private kept: ReadonlySet<JsonObject> | null = null;

  public constructor(record: DataRecord, isAsked: boolean) {
    const parsed = LightRow.parse(record.readString(Resources.jsonColumn));
    const message = parsed ?? {};
    const details = message[ProtocolResources.detailsField];
    this.id = record.readString(Resources.idColumn);
    this.sequence = record.readInteger(Resources.sequenceColumn);
    this.record = record;
    this.whole = Object.isNull(parsed) ? record : new ExpandedRecord(record, parsed);
    this.message = message;
    this.details = Array.isArray(details) ? details.filter(t => LightRow.isObject(t)) : [];
    this.isWhole = Array.isArray(details) && details.length === this.details.length;
    const isElsewhere = this.isElsewhere();
    const isQuiet = LightRow.QUIET_STATUSES.some(t => t === message[ProtocolResources.statusField]);
    const texts = this.details.filter(t => t[ProtocolResources.kindField] === DetailKind.Text);
    const answersChat = message[ProtocolResources.awaitedField] === true || message[ProtocolResources.statusField] === MessageStatus.Completed
      && !Object.isUndefined(LightRow.fieldOf(texts.at(-1), ProtocolResources.replyToField));
    const said = texts.filter(t => !LightRow.isNested(t)).map(t => String(t[ProtocolResources.textField]).trim()).findLast(t => t.length > 0) ?? String.empty;
    const isReply = message[ProtocolResources.authorField] === MessageAuthor.Provider;
    this.isFolded = isReply && isElsewhere && isQuiet && (answersChat || said.length === 0) && !isAsked && !this.showsSomething();
    this.closesLineShown = !isElsewhere && message[ProtocolResources.authorField] !== MessageAuthor.TeamRun
      || isReply && this.hasEnded() && said.length > Resources.emptyReplyLength;
    this.closesLine = this.closesLineShown && !this.isFolded;
    this.height = Resources.rowHeight + Resources.textLineHeight * said.split(Resources.lineSeparator)
      .reduce((sum, t) => sum + Math.ceil(t.length / Resources.textLineLength), 0);
    this.length = this.details.reduce((sum, t) => sum + Number(t[Resources.storedSizeField] ?? 0), record.readString(Resources.jsonColumn).length);
  }

  public get mayBeLight(): boolean {
    return this.isWhole && this.message[ProtocolResources.authorField] === MessageAuthor.Provider && this.hasEnded();
  }

  public get lacksCopy(): boolean {
    return this.isReadable && this.hasEnded();
  }

  public get isReadable(): boolean {
    return this.isWhole;
  }

  public get isCut(): boolean {
    return this.mayBeLight && this.keptSteps().size < this.details.length;
  }

  public cutOf(message: Message): string {
    const kept = this.keptSteps();
    return JSON.stringify({ ...this.message, [ProtocolResources.detailsField]: this.details.filter(t => kept.has(t)),
      [ProtocolResources.filesField]: message.files?.map(t => t.toJson()) });
  }

  public lightRecord(): DataRecord {
    const kept = this.keptSteps();
    const details = this.details.filter(t => kept.has(t) || this.countsFiles(t));
    return details.length === this.details.length ? this.whole
      : new ExpandedRecord(this.record, { ...this.message, [ProtocolResources.detailsField]: details });
  }

  public lightOf(message: Message): Message {
    const kept = this.keptSteps();
    if (this.details.every(t => kept.has(t)))
      return message;
    const places = new Set([...kept].map(t => t[ProtocolResources.sequenceField]));
    return message.withDetails(message.details.filter(t => places.has(t.sequence)), true)
      .withFiles(message.files ?? LightRow.changes.summariesIn(message.details));
  }

  private countsFiles(detail: JsonObject): boolean {
    return Object.isUndefined(this.message[ProtocolResources.filesField]) && LightRow.changes.mayChangeFiles(detail[ProtocolResources.payloadField] ?? null);
  }

  private keptSteps(): ReadonlySet<JsonObject> {
    this.kept ??= this.stepsKept();
    return this.kept;
  }

  private stepsKept(): ReadonlySet<JsonObject> {
    const steps = new Set(StepShortener.stepsIn(this.details));
    const left = this.details.slice(0, -1).filter(t => steps.has(t) || LightRow.isNested(t)
      || [DetailKind.Reasoning, DetailKind.SubAgent].some(u => u === t[ProtocolResources.kindField]));
    const own = left.filter(t => !LightRow.isNested(t));
    const evidence = own.filter(t => LightRow.fieldOf(t, ProtocolResources.sourceField) === ProtocolResources.workingTreeSource);
    const isScratch = (t: JsonObject): boolean => !Object.isUndefined(LightRow.fieldOf(t, ProtocolResources.scratchRootField));
    const step = own.findLast(t => !evidence.includes(t) && LightRow.isCall(t)) ?? own.findLast(t => t[ProtocolResources.kindField] === DetailKind.Reasoning);
    const kept = [step, evidence.findLast(t => isScratch(t)), evidence.findLast(t => !isScratch(t)),
      ...own.filter(t => t[ProtocolResources.kindField] === DetailKind.SubAgent)];
    return new Set(this.details.filter(t => !left.includes(t) || kept.includes(t)));
  }

  private isElsewhere(): boolean {
    const isUser = this.message[ProtocolResources.authorField] === MessageAuthor.User;
    if (isUser)
      return !this.details.some(t => t[ProtocolResources.kindField] === DetailKind.Note)
        && (LightRow.isObject(this.message[ProtocolResources.senderField]) || this.hasSource([ProtocolResources.chatWakeSource]));
    return this.message[ProtocolResources.chatStartedField] === true && !this.hasSource([ProtocolResources.usageHandOffSource])
      || this.hasSource(LightRow.WAKE_SOURCES);
  }

  private hasSource(sources: readonly string[]): boolean {
    return this.details.some(t => sources.some(u => u === LightRow.fieldOf(t, ProtocolResources.sourceField)));
  }

  private hasEnded(): boolean {
    return !Resources.openMessageStatuses.some(t => t === this.message[ProtocolResources.statusField]);
  }

  private showsSomething(): boolean {
    const attachments = this.message[ProtocolResources.attachmentsField];
    const own = this.details.filter(t => !LightRow.isNested(t));
    return Array.isArray(attachments) && attachments.length > 0 || own.some(t => LightRow.showsItself(t)) || new ReplyCalls(own).showsSomething;
  }

  private static showsItself(detail: JsonObject): boolean {
    const kind = detail[ProtocolResources.kindField];
    const plan = kind === DetailKind.Plan ? LightRow.fieldOf(detail, ProtocolResources.textField) ?? String.empty : String.empty;
    return kind === DetailKind.Error || String(plan).trim().length > 0
      || LightRow.fieldOf(detail, ProtocolResources.itemTypeField) === ProtocolResources.imageGenerationItemType
      || LightRow.fieldOf(detail, ProtocolResources.sourceField) === ProtocolResources.handOffSource;
  }

  private static parse(json: string): JsonObject | null {
    try {
      const message: JsonValue = JSON.parse(json);
      return LightRow.isObject(message) ? message : null;
    }
    catch {
      return null;
    }
  }

  private static isCall(detail: JsonObject): boolean {
    return LightRow.STEP_KINDS.some(t => t === detail[ProtocolResources.kindField]) || Object.isString(LightRow.fieldOf(detail, ProtocolResources.toolField));
  }

  private static isNested(detail: JsonObject): boolean {
    return Object.isNumber(detail[ProtocolResources.parentSequenceField]);
  }

  private static fieldOf(detail: JsonObject | undefined, field: string): JsonValue | undefined {
    const payload = detail?.[ProtocolResources.payloadField];
    return LightRow.isObject(payload) ? payload[field] : undefined;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
