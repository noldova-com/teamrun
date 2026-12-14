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
import { Approval, DetailKind, JsonDepth, Message, MessageAuthor, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import { Resources } from "../../resources.js";

export class StoredMessageReader {
  private readonly log: ILog | null;
  private readonly logged: Set<string> = new Set();

  public constructor(log: ILog | null = null) {
    this.log = log;
  }

  public readAll(records: readonly DataRecord[]): readonly Message[] {
    return records.map(t => this.read(t)).filter(t => !Object.isNull(t));
  }

  public read(record: DataRecord): Message | null {
    const text = record.readString(Resources.jsonColumn);
    const json = this.objectOf(text);
    if (Object.isNull(json))
      return null;
    try {
      return Message.fromJson(json);
    }
    catch (error) {
      this.note(json[ProtocolResources.idField], error);
    }
    try {
      return Message.fromJson({ ...json, [ProtocolResources.detailsField]: this.detailsOf(json).map(t => t.toJson()) });
    }
    catch {
      return StoredMessageReader.standIn(json, text);
    }
  }

  public readDetails(record: DataRecord): readonly MessageDetail[] {
    const json = this.objectOf(record.readString(Resources.jsonColumn));
    return Object.isNull(json) ? [] : this.detailsOf(json);
  }

  public readApprovals(records: readonly DataRecord[]): readonly Approval[] {
    return records.map(t => this.readApproval(t)).filter(t => !Object.isNull(t));
  }

  public readApproval(record: DataRecord): Approval | null {
    const json = this.objectOf(record.readString(Resources.jsonColumn));
    if (Object.isNull(json))
      return null;
    try {
      return Approval.fromJson(json);
    }
    catch (error) {
      this.note(json[ProtocolResources.idField], error);
      return null;
    }
  }

  private objectOf(text: string): JsonObject | null {
    try {
      return JsonDepth.parse(text).toJson();
    }
    catch (error) {
      this.note(null, error);
      return null;
    }
  }

  private detailsOf(json: JsonObject): readonly MessageDetail[] {
    const details = json[ProtocolResources.detailsField];
    const createdAt = StoredMessageReader.timeOf(json[ProtocolResources.createdAtField]);
    return (Array.isArray(details) ? details : []).map((detail, index) => {
      try {
        return MessageDetail.fromJson(detail);
      }
      catch (error) {
        this.note(json[ProtocolResources.idField], error);
        const fields: JsonObject = StoredMessageReader.isJsonObject(detail) ? detail : {};
        const sequence = fields[ProtocolResources.sequenceField];
        return new MessageDetail(StoredMessageReader.isPosition(sequence) ? sequence : index, DetailKind.Note, Resources.storedStepUnreadable,
          { [ProtocolResources.storedJsonField]: JSON.stringify(detail) }, createdAt);
      }
    });
  }

  private note(id: JsonValue | undefined, error: unknown): void {
    const name = Object.isString(id) ? id : Resources.storedWithoutId;
    if (!this.logged.has(name))
      this.log?.write(Resources.formatStoredMessageUnreadable(name, Resources.formatFailureKind(error)));
    this.logged.add(name);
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
