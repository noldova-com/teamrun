/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";

import { DetailKind } from "../enums/detail-kind.js";
import { Resources } from "../resources.js";
import { JsonDepth } from "../services/json-depth.js";
import { ContentClip } from "./content-clip.js";

export class MessageDetail {
  public readonly sequence: number;
  public readonly kind: DetailKind;
  public readonly text: string;
  public readonly payload: JsonValue;
  public readonly createdAt: string;
  public readonly parentSequence: number | null;
  public readonly clips: readonly ContentClip[];
  public readonly cuts: readonly ContentClip[];
  public readonly endedAt: string | null;

  public constructor(sequence: number, kind: DetailKind, text: string, payload: JsonValue, createdAt: string, parentSequence: number | null = null,
    clips: readonly ContentClip[] = [], cuts: readonly ContentClip[] = [], endedAt: string | null = null) {
    if (!Number.isInteger(sequence) || sequence < 0)
      throw new ArgumentOutOfRangeException(Resources.sequenceField, sequence);
    if (!Object.isNull(parentSequence) && (!Number.isInteger(parentSequence) || parentSequence < 0 || parentSequence >= sequence))
      throw new ArgumentOutOfRangeException(Resources.parentSequenceField, parentSequence);
    if (!Object.isNull(parentSequence) && kind === DetailKind.Text)
      throw new ArgumentException(Resources.nestedTextDetail, Resources.parentSequenceField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    if (!Object.isNull(endedAt))
      ArgumentException.throwIfNullOrWhitespace(endedAt, Resources.endedAtField);

    this.sequence = sequence;
    this.kind = kind;
    this.text = text;
    this.payload = JsonDepth.limit(payload, Resources.payloadMaximumDepth);
    this.createdAt = createdAt;
    this.parentSequence = parentSequence;
    this.clips = [...clips];
    this.cuts = [...cuts];
    this.endedAt = endedAt;
  }

  public get isNested(): boolean {
    return !Object.isNull(this.parentSequence);
  }

  public get isPartial(): boolean {
    return this.clips.length > 0 || this.cuts.length > 0;
  }

  public get isUnreadable(): boolean {
    return this.kind === DetailKind.Note && MessageDetail.isJsonObject(this.payload) && Object.isString(this.payload[Resources.storedJsonField]);
  }

  public static repeatsCommand(title: string, command: string): boolean {
    const text = title.trim();
    const script = command.trim();
    if (text === script)
      return true;
    const match = Resources.commandTitleWrapper.exec(text);
    return !Object.isNull(match) && (match[2] ?? match[3]) === script;
  }

  public static fromJson(value: unknown, path?: string): MessageDetail {
    return MessageDetail.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): MessageDetail {
    const sequence = reader.readInteger(Resources.sequenceField);
    const kind = reader.readOneOf(Resources.kindField, Object.values(DetailKind));
    const text = reader.readString(Resources.textField);
    return new MessageDetail(
      sequence,
      kind,
      text,
      MessageDetail.withSharedOutput(reader.readValue(Resources.payloadField), text),
      reader.readNonBlankString(Resources.createdAtField),
      reader.hasField(Resources.parentSequenceField) ? reader.readNullableInteger(Resources.parentSequenceField) : null,
      reader.hasField(Resources.clipsField) ? reader.readObjectArray(Resources.clipsField).map(t => ContentClip.fromReader(t)) : [],
      reader.hasField(Resources.cutsField) ? reader.readObjectArray(Resources.cutsField).map(t => ContentClip.fromReader(t)) : [],
      reader.readOptionalString(Resources.endedAtField) ?? null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.sequenceField]: this.sequence,
      [Resources.kindField]: this.kind,
      [Resources.textField]: this.text,
      [Resources.payloadField]: this.payload,
      [Resources.createdAtField]: this.createdAt,
      ...(Object.isNull(this.parentSequence) ? {} : { [Resources.parentSequenceField]: this.parentSequence }),
      ...(this.clips.length === 0 ? {} : { [Resources.clipsField]: this.clips.map(t => t.toJson()) }),
      ...(this.cuts.length === 0 ? {} : { [Resources.cutsField]: this.cuts.map(t => t.toJson()) }),
      ...(Object.isNull(this.endedAt) ? {} : { [Resources.endedAtField]: this.endedAt })
    };
  }

  private static withSharedOutput(payload: JsonValue, text: string): JsonValue {
    if (!MessageDetail.isJsonObject(payload))
      return payload;
    const output = payload[Resources.shellOutputField];
    if (!Object.isString(output) || output.length < Resources.sharedOutputMinimumLength)
      return payload;
    const start = text.lastIndexOf(output);
    const length = output.length;
    if (start < 0)
      return payload;
    return {
      ...payload,
      get [Resources.shellOutputField](): string {
        return text.substring(start, start + length);
      }
    };
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
