/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { Approval, DetailKind, JsonDepth, Message, MessageAuthor, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import { ExpandedRecord } from "../../models/expanded-record.js";
import { Resources } from "../../resources.js";

export class StoredMessageReader {
  private readonly log: ILog | null;
  private readonly logged: Set<string> = new Set();
  private readonly counted: Set<string> = new Set();

  public constructor(log: ILog | null = null) {
    this.log = log;
  }

  public static strictOf(record: DataRecord): Message | null {
    try {
      return Message.fromReader(StoredMessageReader.parsed(record));
    }
    catch {
      return null;
    }
  }

  public readAll(records: readonly DataRecord[]): readonly Message[] {
    return records.map(t => this.read(t)).filter(t => !Object.isNull(t));
  }

  public read(record: DataRecord): Message | null {
    const row = StoredMessageReader.placeOf(record);
    const reader = this.readerOf(record);
    if (Object.isNull(reader))
      return StoredMessageReader.standIn(row, record.readString(Resources.jsonColumn));
    const json = reader.toJson();
    try {
      return Message.fromReader(reader);
    }
    catch (error) {
      this.note(record, json, error);
    }
    try {
      return Message.fromJson({ ...json, [ProtocolResources.detailsField]: this.detailsOf(record, json).map(t => t.toJson()) });
    }
    catch {
      return StoredMessageReader.standIn({ ...json, ...row }, record.readString(Resources.jsonColumn));
    }
  }

  public readDetails(record: DataRecord): readonly MessageDetail[] {
    const json = this.readerOf(record)?.toJson();
    return Object.isUndefined(json) ? [] : this.detailsOf(record, json);
  }

  public readApprovals(records: readonly DataRecord[]): readonly Approval[] {
    return records.map(t => this.readApproval(t)).filter(t => !Object.isNull(t));
  }

  public readApproval(record: DataRecord): Approval | null {
    const json = this.readerOf(record)?.toJson();
    if (Object.isUndefined(json))
      return null;
    try {
      return Approval.fromJson(json);
    }
    catch (error) {
      this.note(record, json, error);
      return null;
    }
  }

  public noteUnreadable(name: string, error: unknown): void {
    if (!this.logged.has(name))
      this.log?.write(Resources.formatStoredMessageUnreadable(name, Resources.formatFailureKind(error)));
    this.logged.add(name);
  }

  private readerOf(record: DataRecord): JsonReader | null {
    try {
      return StoredMessageReader.parsed(record);
    }
    catch (error) {
      this.note(record, {}, error);
      return null;
    }
  }

  private detailsOf(record: DataRecord, json: JsonObject): readonly MessageDetail[] {
    const stored = json[ProtocolResources.detailsField];
    const details: readonly JsonValue[] = Array.isArray(stored) ? stored : [];
    const places = details.map(t => StoredMessageReader.isJsonObject(t) ? t[ProtocolResources.sequenceField] : undefined);
    const first = places.findIndex(t => StoredMessageReader.isPosition(t));
    const start = places[first];
    let last = Math.max(0, (StoredMessageReader.isPosition(start) ? start : 0) - Math.max(0, first)) - 1;
    const createdAt = StoredMessageReader.timeOf(json[ProtocolResources.createdAtField]);
    const read = details.map((detail, index) => {
      const place = places[index];
      last = StoredMessageReader.isPosition(place) ? place : last + 1;
      try {
        return MessageDetail.fromJson(detail);
      }
      catch (error) {
        this.note(record, json, error);
        const isMissing = StoredMessageReader.isJsonObject(detail) && !Object.isUndefined(detail[Resources.missingField]);
        return new MessageDetail(last, DetailKind.Note, isMissing ? Resources.storedStepIncomplete : Resources.storedStepUnreadable,
          { [ProtocolResources.storedJsonField]: JSON.stringify(detail) }, createdAt);
      }
    });
    this.count(StoredMessageReader.nameOf(record, json), read);
    return read;
  }

  private count(name: string, details: readonly MessageDetail[]): void {
    const count = details.filter(t => t.isUnreadable).length;
    if (count === 0 || this.counted.has(name))
      return;
    this.log?.write(Resources.formatUnreadableSteps(name, count, details.length));
    this.counted.add(name);
  }

  private note(record: DataRecord, json: JsonObject, error: unknown): void {
    this.noteUnreadable(StoredMessageReader.nameOf(record, json), error);
  }

  private static parsed(record: DataRecord): JsonReader {
    return record instanceof ExpandedRecord ? JsonReader.fromValue(JsonDepth.limit(record.value, JsonReader.maximumDepth))
      : JsonDepth.parse(record.readString(Resources.jsonColumn));
  }

  private static nameOf(record: DataRecord, json: JsonObject): string {
    const id = record.hasField(Resources.idColumn) ? record.readString(Resources.idColumn) : json[ProtocolResources.idField];
    return Object.isString(id) ? id : Resources.storedWithoutId;
  }

  private static placeOf(record: DataRecord): JsonObject {
    return record.hasField(Resources.sequenceColumn) ? {
      [ProtocolResources.idField]: record.readString(Resources.idColumn), [ProtocolResources.chatIdField]: record.readString(Resources.chatIdColumn),
      [ProtocolResources.sequenceField]: record.readInteger(Resources.sequenceColumn), [ProtocolResources.createdAtField]: record.readString(Resources.createdAtColumn)
    } : {};
  }

  private static standIn(json: JsonObject, text: string): Message | null {
    const id = json[ProtocolResources.idField];
    const chatId = json[ProtocolResources.chatIdField];
    const sequence = json[ProtocolResources.sequenceField];
    if (!StoredMessageReader.isName(id) || !StoredMessageReader.isName(chatId) || !StoredMessageReader.isPosition(sequence))
      return null;
    const createdAt = StoredMessageReader.timeOf(json[ProtocolResources.createdAtField]);
    return new Message(id, chatId, sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, Resources.storedMessageUnreadable, { [ProtocolResources.storedJsonField]: text }, createdAt)], null, createdAt, null, createdAt);
  }

  private static timeOf(value: JsonValue | undefined): string {
    return StoredMessageReader.isName(value) ? value : new Date(0).toISOString();
  }

  private static isName(value: JsonValue | undefined): value is string {
    return Object.isString(value) && !String.isNullOrWhitespace(value);
  }

  private static isPosition(value: JsonValue | undefined): value is number {
    return Object.isNumber(value) && Number.isInteger(value) && value >= 0;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
