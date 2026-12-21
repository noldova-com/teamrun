/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { constants, zstdCompressSync, zstdDecompressSync } from "node:zlib";

import "@noldova/context.core";
import { DataException, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, JsonDepth, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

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

  public async compactAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<string> {
    const message = JsonDepth.parseValue(json);
    const details = StoredValues.detailsOf(message);
    const found = Object.isNull(details) ? [] : this.longValuesOf(details);
    const ids = found.length === 0 ? new Map<string, number>() : await this.storeAsync(found, transaction);
    const used = JSON.stringify([...new Set(ids.values())]);
    await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, used]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteOtherMessageContentUses, [messageId, used]));
    if (found.length === 0 || !StoredValues.isObject(message) || Object.isNull(details))
      return json;
    return JSON.stringify(StoredValues.withStored(message, details, found, ids, Buffer.byteLength(json, Resources.utf8Encoding)));
  }

  public async expandAsync(records: readonly DataRecord[], read: (query: SqlQuery) => Promise<readonly DataRecord[]>,
    signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const marked = new Map<DataRecord, JsonValue>();
    for (const record of records)
      if (record.hasField(Resources.jsonColumn)) {
        const json = record.readNullableString(Resources.jsonColumn);
        if (!Object.isNull(json) && StoredValues.isStored(json))
          marked.set(record, JsonDepth.parseValue(json));
      }
    if (marked.size === 0)
      return records;
    await StepPace.hearStopAsync(signal);
    const ids = new Set<number>();
    for (const value of marked.values())
      StoredValues.collectIds(value, ids);
    const contents = await StoredValues.readAsync([...ids], read);
    return records.map(t => {
      const value = marked.get(t);
      return Object.isUndefined(value) ? t : new ExpandedRecord(t, JSON.stringify(StoredValues.expanded(value, contents)));
    });
  }

  public static async readAsync(ids: readonly number[], read: (query: SqlQuery) => Promise<readonly DataRecord[]>): Promise<ReadonlyMap<number, string>> {
    const contents = new Map<number, string>();
    if (ids.length === 0)
      return contents;
    for (const record of await read(new SqlQuery(Resources.selectMessageContentData, [JSON.stringify(ids)])))
      contents.set(record.readInteger(Resources.idColumn),
        zstdDecompressSync(Buffer.from(record.readString(Resources.dataColumn), "hex")).toString("utf8"));
    return contents;
  }

  public static expanded(value: JsonValue, contents: ReadonlyMap<number, string>): JsonValue {
    if (!StoredValues.isObject(value))
      return value;
    const details = value[ProtocolResources.detailsField];
    const { [Resources.storedLengthField]: length, ...rest } = value;
    if (Object.isUndefined(length) && !Array.isArray(details))
      return value;
    return Array.isArray(details) ? { ...rest, [ProtocolResources.detailsField]: details.map(t => StoredValues.expandedDetail(t, contents)) } : rest;
  }

  public static expandedDetail(detail: JsonValue, contents: ReadonlyMap<number, string>): JsonValue {
    if (!StoredValues.isObject(detail))
      return detail;
    const stored = detail[Resources.storedValuesField];
    if (!Array.isArray(stored))
      return detail;
    let expanded: JsonValue = Object.fromEntries(Object.entries(detail)
      .filter(([key]) => key !== Resources.storedValuesField && key !== Resources.storedSizeField));
    for (const entry of stored) {
      if (!StoredValues.isObject(entry))
        continue;
      const path = entry[Resources.pathField];
      const content = entry[Resources.contentField];
      const text = typeof content === "number" ? contents.get(content) : undefined;
      if (Array.isArray(path) && !Object.isUndefined(text))
        expanded = StoredValues.replaced(expanded, StoredValues.pathOf(path), 0, entry[Resources.listField] === true ? JsonDepth.parseValue(text) : text);
    }
    return expanded;
  }

  private longValuesOf(details: readonly JsonValue[]): readonly LongValue[] {
    const found: LongValue[] = [];
    details.forEach((detail, index) => {
      if (!StoredValues.isObject(detail) || detail[ProtocolResources.kindField] === DetailKind.Text || !Object.isUndefined(detail[Resources.storedValuesField]))
        return;
      for (const field of [ProtocolResources.textField, ProtocolResources.payloadField])
        if (!Object.isUndefined(detail[field]))
          this.collect(index, [field], detail[field], found);
    });
    return found;
  }

  private collect(detail: number, path: readonly (string | number)[], value: JsonValue | undefined, found: LongValue[]): void {
    if (Object.isString(value)) {
      if (value.length >= this.threshold)
        found.push(new LongValue(detail, path, value, value.slice(0, Resources.storedHeadLength), false));
    }
    else if (Array.isArray(value)) {
      const list = StoredValues.listOf(value);
      if (!Object.isNull(list) && list.reduce((total, t) => total + t.length, 0) >= this.threshold)
        found.push(new LongValue(detail, path, JSON.stringify(list), StoredValues.headOf(list), true));
      else if (value.length > 0 && value.every(t => StoredValues.isObject(t)) && JSON.stringify(value).length >= this.threshold)
        found.push(new LongValue(detail, path, JSON.stringify(value), value.map(t => StoredValues.cut(t)), true));
      else
        value.forEach((item, index) => this.collect(detail, [...path, index], item, found));
    }
    else if (StoredValues.isObject(value))
      for (const [name, item] of Object.entries(value))
        this.collect(detail, [...path, name], item, found);
  }

  private async storeAsync(found: readonly LongValue[], transaction: SqlTransaction): Promise<ReadonlyMap<string, number>> {
    const values = new Map(found.map(t => [t.hash, t.value]));
    const hashes = JSON.stringify([...values.keys()]);
    const ids = await StoredValues.idsOfAsync(hashes, transaction);
    const level = { [constants.ZSTD_c_compressionLevel]: Resources.storedCompressionLevel };
    for (const [hash, value] of values)
      if (!ids.has(hash))
        await transaction.executeAsync(new SqlQuery(Resources.insertMessageContent,
          [hash, value.length, zstdCompressSync(Buffer.from(value, "utf8"), { params: level }).toString("hex")]));
    return ids.size === values.size ? ids : StoredValues.idsOfAsync(hashes, transaction);
  }

  private static async idsOfAsync(hashes: string, transaction: SqlTransaction): Promise<Map<string, number>> {
    const records = await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [hashes]));
    return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readInteger(Resources.idColumn)]));
  }

  private static withStored(message: JsonObject, details: readonly JsonValue[], found: readonly LongValue[], ids: ReadonlyMap<string, number>,
    length: number): JsonObject {
    const stored = details.map((detail, index) => {
      const own = found.filter(t => t.detail === index);
      if (own.length === 0 || !StoredValues.isObject(detail))
        return detail;
      const compact = Object.fromEntries(Object.entries(detail).map(([name, item]) => [name,
        own.reduce((current, t) => t.path[0] === name ? StoredValues.replaced(current, t.path, 1, t.head) : current, item)]));
      const entries = own.map(t => ({ [Resources.pathField]: [...t.path], [Resources.contentField]: StoredValues.idOf(ids, t.hash),
        [Resources.lengthField]: t.value.length, ...(t.isList ? { [Resources.listField]: true } : {}) }));
      return { ...compact, [Resources.storedValuesField]: entries, [Resources.storedSizeField]: JSON.stringify(detail).length };
    });
    return { ...message, [ProtocolResources.detailsField]: stored, [Resources.storedLengthField]: length };
  }

  private static listOf(value: readonly JsonValue[]): readonly string[] | null {
    const list = value.filter(t => Object.isString(t));
    return list.length === value.length && list.length > 0 ? list : null;
  }

  private static headOf(list: readonly string[]): readonly string[] {
    const head: string[] = [];
    let length = 0;
    for (const item of list) {
      length += item.length;
      if (head.length > 0 && length > Resources.storedHeadLength)
        break;
      head.push(item.slice(0, Resources.storedHeadLength));
    }
    return head;
  }

  private static cut(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return value.slice(0, Resources.storedItemHeadLength);
    if (Array.isArray(value))
      return value.map(t => StoredValues.cut(t));
    return StoredValues.isObject(value) ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, StoredValues.cut(item)])) : value;
  }

  private static replaced(value: JsonValue, path: readonly (string | number)[], index: number, text: JsonValue): JsonValue {
    if (index >= path.length)
      return text;
    const key = path[index];
    if (Array.isArray(value) && typeof key === "number" && key < value.length)
      return value.map((item, place) => place === key ? StoredValues.replaced(item, path, index + 1, text) : item);
    if (!StoredValues.isObject(value) || !Object.isString(key))
      return value;
    const child = value[key];
    return Object.isUndefined(child) ? value : { ...value, [key]: StoredValues.replaced(child, path, index + 1, text) };
  }

  private static idOf(ids: ReadonlyMap<string, number>, hash: string): number {
    const id = ids.get(hash);
    if (Object.isUndefined(id))
      throw new DataException(Resources.formatContentNotStored(hash));
    return id;
  }

  private static pathOf(path: readonly JsonValue[]): readonly (string | number)[] {
    return path.filter(t => Object.isString(t) || typeof t === "number");
  }

  private static collectIds(value: JsonValue, ids: Set<number>): void {
    const details = StoredValues.detailsOf(value);
    if (!Object.isNull(details))
      for (const detail of details)
        StoredValues.collectDetailIds(detail, ids);
  }

  private static detailsOf(value: JsonValue): readonly JsonValue[] | null {
    const details = StoredValues.isObject(value) ? value[ProtocolResources.detailsField] : undefined;
    return Array.isArray(details) ? details : null;
  }

  public static collectDetailIds(detail: JsonValue, ids: Set<number>): void {
    const stored = StoredValues.isObject(detail) ? detail[Resources.storedValuesField] : undefined;
    if (Array.isArray(stored))
      for (const entry of stored) {
        const content = StoredValues.isObject(entry) ? entry[Resources.contentField] : undefined;
        if (typeof content === "number")
          ids.add(content);
      }
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
