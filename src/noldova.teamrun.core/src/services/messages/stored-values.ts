/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { constants, zstdCompressSync, zstdDecompressSync } from "node:zlib";

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, JsonDepth, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { CompactMessage } from "../../models/compact-message.js";
import { ExpandedRecord } from "../../models/expanded-record.js";
import { LongValue } from "../../models/long-value.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";

export class StoredValues {
  private readonly threshold: number;

  public constructor(threshold: number = Resources.storedValueLength) {
    this.threshold = threshold;
  }

  public static isStored(json: string): boolean {
    return json.includes(Resources.storedMarker);
  }

  public static hasStored(record: DataRecord): boolean {
    if (!record.hasField(Resources.jsonColumn))
      return false;
    const json = record.readNullableString(Resources.jsonColumn);
    return !Object.isNull(json) && StoredValues.isStored(json);
  }

  public async compactAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<CompactMessage> {
    const message = JsonDepth.parseValue(json);
    const details = StoredValues.detailsOf(message);
    const found = Object.isNull(details) ? [] : this.longValuesOf(details);
    if (!StoredValues.isObject(message) || Object.isNull(details) || found.length === 0) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
      return new CompactMessage(json);
    }
    const ids = await StoredValues.storeAsync(found, transaction);
    const used = JSON.stringify([...new Set(ids.values())]);
    await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, used]));
    const compact = StoredValues.markedOf(StoredValues.withStored(message, details, found, ids), json);
    if (compact.length >= json.length || !await StoredValues.readsBackAsync(compact, json, transaction)) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
      return new CompactMessage(json);
    }
    await transaction.executeAsync(new SqlQuery(Resources.deleteOtherMessageContentUses, [messageId, used]));
    return new CompactMessage(compact, Buffer.byteLength(json, Resources.utf8Encoding));
  }

  public async expandAsync(records: readonly DataRecord[], transaction: SqlTransaction, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const marked = new Map<DataRecord, JsonValue>();
    const ids = new Set<number>();
    for (const record of records.filter(t => StoredValues.hasStored(t))) {
      const value = StoredValues.valueOf(record.readString(Resources.jsonColumn));
      const details = Object.isUndefined(value) ? null : StoredValues.detailsOf(value);
      if (Object.isUndefined(value) || Object.isNull(details) || !details.some(t => StoredValues.isShortened(t)))
        continue;
      marked.set(record, value);
      for (const detail of details)
        StoredValues.collectIds(detail, ids);
    }
    if (marked.size === 0)
      return records;
    await StepPace.hearStopAsync(signal);
    const contents = await StoredValues.readAsync([...ids], transaction);
    return records.map(t => {
      const value = marked.get(t);
      return Object.isUndefined(value) ? t : new ExpandedRecord(t, JSON.stringify(StoredValues.expanded(value, contents)));
    });
  }

  public static async expandDetailAsync(detail: JsonValue, transaction: SqlTransaction): Promise<JsonValue> {
    const ids = new Set<number>();
    StoredValues.collectIds(detail, ids);
    return StoredValues.expandedDetail(detail, await StoredValues.readAsync([...ids], transaction));
  }

  private static async readAsync(ids: readonly number[], transaction: SqlTransaction): Promise<ReadonlyMap<number, JsonValue>> {
    const contents = new Map<number, JsonValue>();
    if (ids.length === 0)
      return contents;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentData, [JSON.stringify(ids)]))) {
      const value = StoredValues.contentOf(record);
      if (!Object.isUndefined(value))
        contents.set(record.readInteger(Resources.idColumn), value);
    }
    return contents;
  }

  private static expanded(value: JsonValue, contents: ReadonlyMap<number, JsonValue>): JsonValue {
    const details = StoredValues.detailsOf(value);
    if (!StoredValues.isObject(value) || Object.isNull(details))
      return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== Resources.storedMarksField)
      .map(([key, item]) => [key, key === ProtocolResources.detailsField ? details.map(t => StoredValues.expandedDetail(t, contents)) : item]));
  }

  private static expandedDetail(detail: JsonValue, contents: ReadonlyMap<number, JsonValue>): JsonValue {
    const stored = StoredValues.isObject(detail) ? detail[Resources.storedValuesField] : undefined;
    if (!StoredValues.isObject(detail) || Object.isUndefined(stored))
      return detail;
    let expanded: JsonValue | undefined = Object.fromEntries(Object.entries(detail)
      .filter(([key]) => key !== Resources.storedValuesField && key !== Resources.storedSizeField));
    for (const entry of Array.isArray(stored) ? stored : [stored]) {
      const path = StoredValues.isObject(entry) ? entry[Resources.pathField] : undefined;
      const content = StoredValues.isObject(entry) ? entry[Resources.contentField] : undefined;
      const value = Object.isNumber(content) ? contents.get(content) : undefined;
      expanded = Array.isArray(path) && !Object.isUndefined(value) && !Object.isUndefined(expanded)
        ? StoredValues.replaced(expanded, path, 0, value) : undefined;
    }
    return Object.isUndefined(expanded) ? StoredValues.unreadable(detail) : expanded;
  }

  private static unreadable(detail: JsonObject): JsonObject {
    const sequence = detail[ProtocolResources.sequenceField];
    return { ...(Object.isUndefined(sequence) ? {} : { [ProtocolResources.sequenceField]: sequence }), [Resources.unreadableField]: detail };
  }

  private static async readsBackAsync(compact: string, json: string, transaction: SqlTransaction): Promise<boolean> {
    const value = JsonDepth.parseValue(compact);
    const details = StoredValues.detailsOf(value);
    const ids = new Set<number>();
    if (!Object.isNull(details))
      for (const detail of details)
        StoredValues.collectIds(detail, ids);
    return JSON.stringify(StoredValues.expanded(value, await StoredValues.readAsync([...ids], transaction))) === json;
  }

  private static markedOf(message: JsonObject, json: string): string {
    const compact = JSON.stringify(message);
    const marks = Resources.searchedTexts.filter(t => t.isLostIn(compact, json)).map(t => t.mark);
    return marks.length === 0 ? compact : JSON.stringify({ ...message, [Resources.storedMarksField]: marks });
  }

  private longValuesOf(details: readonly JsonValue[]): readonly LongValue[] {
    const found: LongValue[] = [];
    details.forEach((detail, index) => {
      if (!StoredValues.isObject(detail) || detail[ProtocolResources.kindField] === DetailKind.Text)
        return;
      for (const field of [ProtocolResources.textField, ProtocolResources.payloadField])
        this.collect(index, [field], detail[field], found);
    });
    return found;
  }

  private collect(detail: number, path: readonly (string | number)[], value: JsonValue | undefined, found: LongValue[]): void {
    if (Object.isString(value)) {
      if (value.length >= this.threshold && Resources.unblankPattern.test(value))
        found.push(new LongValue(detail, path, JSON.stringify(value), StoredValues.cut(value)));
    }
    else if (Array.isArray(value)) {
      const text = StoredValues.isList(value) ? JSON.stringify(value) : String.empty;
      if (text.length >= this.threshold)
        found.push(new LongValue(detail, path, text, StoredValues.headOf(value)));
      else
        value.forEach((item, index) => this.collect(detail, [...path, index], item, found));
    }
    else if (StoredValues.isObject(value))
      for (const [name, item] of Object.entries(value))
        if (path.length > 1 || name !== ProtocolResources.checkpointReasonField)
          this.collect(detail, [...path, name], item, found);
  }

  private static async storeAsync(found: readonly LongValue[], transaction: SqlTransaction): Promise<ReadonlyMap<string, number>> {
    const texts = new Map(found.map(t => [t.hash, t.text]));
    const hashes = JSON.stringify([...texts.keys()]);
    const ids = StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [hashes])));
    if (ids.size === texts.size)
      return ids;
    const options = { params: { [constants.ZSTD_c_compressionLevel]: Resources.storedCompressionLevel, [constants.ZSTD_c_checksumFlag]: 1 } };
    for (const [hash, text] of texts)
      if (!ids.has(hash))
        await transaction.executeAsync(new SqlQuery(Resources.insertMessageContent,
          [hash, text.length, zstdCompressSync(Buffer.from(text, Resources.utf8Encoding), options).toString("hex")]));
    return StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [hashes])));
  }

  private static idsOf(records: readonly DataRecord[]): ReadonlyMap<string, number> {
    return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readInteger(Resources.idColumn)]));
  }

  private static withStored(message: JsonObject, details: readonly JsonValue[], found: readonly LongValue[], ids: ReadonlyMap<string, number>): JsonObject {
    const stored = details.map((detail, index) => {
      const own = found.filter(t => t.detail === index);
      if (own.length === 0 || !StoredValues.isObject(detail))
        return detail;
      let short: JsonValue | undefined = detail;
      for (const value of own)
        short = Object.isUndefined(short) ? short : StoredValues.replaced(short, value.path, 0, value.head);
      const entries = own.map(t => ({ [Resources.pathField]: [...t.path], [Resources.contentField]: ids.get(t.hash) ?? null }));
      return StoredValues.isObject(short) ? { ...short, [Resources.storedValuesField]: entries,
        [Resources.storedSizeField]: JSON.stringify(detail).replace(Resources.surrogatePairPattern, Resources.space).length } : detail;
    });
    return { ...message, [ProtocolResources.detailsField]: stored };
  }

  private static isList(value: readonly JsonValue[]): boolean {
    return value.length > 0 && (value.every(t => Object.isString(t)) || value.every(t => StoredValues.isObject(t)));
  }

  private static headOf(list: readonly JsonValue[]): JsonValue {
    const statuses = new Set<string>();
    let hasPath = false;
    const head: JsonValue[] = [];
    for (const item of list) {
      if (!StoredValues.isObject(item))
        return Object.isString(item) ? [StoredValues.cut(item)] : [];
      const status = JSON.stringify([item[ProtocolResources.statusField]]);
      const isPath = StoredValues.isUnblank(item[Resources.pathField]);
      if (!statuses.has(status) || (isPath && !hasPath))
        head.push(Object.fromEntries(Object.entries(item).filter(([key]) => key === ProtocolResources.statusField || key === Resources.pathField)));
      statuses.add(status);
      hasPath ||= isPath;
    }
    return head;
  }

  private static isUnblank(value: JsonValue | undefined): boolean {
    return Object.isString(value) && Resources.unblankPattern.test(value);
  }

  private static cut(value: string): string {
    if (value.length <= Resources.storedHeadLength)
      return value;
    const head = value.slice(0, Resources.storedHeadLength);
    return `${Resources.unblankPattern.test(head) ? head.replace(Resources.halfPairPattern, String.empty) : String.empty}${Resources.ellipsis}`;
  }

  private static replaced(value: JsonValue, path: readonly JsonValue[], index: number, item: JsonValue): JsonValue | undefined {
    const key = path[index];
    if (Object.isUndefined(key))
      return item;
    if (Array.isArray(value)) {
      const inner = Object.isNumber(key) ? StoredValues.replacedIn(value[key], path, index, item) : undefined;
      return Object.isUndefined(inner) ? undefined : value.map((t, place) => place === key ? inner : t);
    }
    if (!StoredValues.isObject(value) || !Object.isString(key))
      return undefined;
    const inner = StoredValues.replacedIn(value[key], path, index, item);
    return Object.isUndefined(inner) ? undefined : Object.fromEntries(Object.entries(value).map(([name, t]) => [name, name === key ? inner : t]));
  }

  private static replacedIn(child: JsonValue | undefined, path: readonly JsonValue[], index: number, item: JsonValue): JsonValue | undefined {
    return Object.isUndefined(child) ? undefined : StoredValues.replaced(child, path, index + 1, item);
  }

  private static contentOf(record: DataRecord): JsonValue | undefined {
    try {
      return JsonDepth.parseValue(zstdDecompressSync(Buffer.from(record.readString(Resources.dataColumn), "hex")).toString(Resources.utf8Encoding));
    }
    catch {
      return undefined;
    }
  }

  private static valueOf(text: string): JsonValue | undefined {
    try {
      return JsonDepth.parseValue(text);
    }
    catch {
      return undefined;
    }
  }

  private static collectIds(detail: JsonValue, ids: Set<number>): void {
    const stored = StoredValues.isObject(detail) ? detail[Resources.storedValuesField] : undefined;
    for (const entry of Array.isArray(stored) ? stored : []) {
      const content = StoredValues.isObject(entry) ? entry[Resources.contentField] : undefined;
      if (Object.isNumber(content))
        ids.add(content);
    }
  }

  private static isShortened(detail: JsonValue): boolean {
    return StoredValues.isObject(detail) && !Object.isUndefined(detail[Resources.storedValuesField]);
  }

  private static detailsOf(value: JsonValue): readonly JsonValue[] | null {
    const details = StoredValues.isObject(value) ? value[ProtocolResources.detailsField] : undefined;
    return Array.isArray(details) ? details : null;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
