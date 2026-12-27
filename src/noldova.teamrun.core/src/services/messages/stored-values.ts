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
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, JsonDepth, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ValueReturn } from "../../enums/value-return.js";
import { CompactMessage } from "../../models/compact-message.js";
import { ExpandedRecord } from "../../models/expanded-record.js";
import { LongValue } from "../../models/long-value.js";
import { PreparedContent } from "../../models/prepared-content.js";
import { PreparedMessage } from "../../models/prepared-message.js";
import { Resources } from "../../resources.js";
import { StepPace } from "../step-pace.js";
import { DatabaseDamage } from "./database-damage.js";

export class StoredValues {
  public readonly threshold: number;

  public constructor(threshold: number = Resources.storedValueLength) {
    this.threshold = threshold;
  }

  public static isStored(json: string): boolean {
    return Resources.storedMarkers.some(t => json.includes(t));
  }

  public static hasStored(record: DataRecord): boolean {
    if (!record.hasField(Resources.jsonColumn))
      return false;
    const json = record.readNullableString(Resources.jsonColumn);
    return !Object.isNull(json) && StoredValues.isStored(json);
  }

  public static messageOf(json: string): JsonObject {
    return StoredValues.objectOf(StoredValues.valueOf(json));
  }

  public static unreadableFormsOf(detail: JsonValue): readonly JsonValue[] {
    return StoredValues.isShortened(detail)
      ? [Resources.unreadableField, Resources.missingField].map(t => StoredValues.kept(detail, t)) : [detail];
  }

  public static stepsOf(json: string): readonly JsonValue[] {
    return StoredValues.detailsOf(StoredValues.valueOf(json));
  }

  public static isShortened(step: JsonValue): boolean {
    return Resources.storedFields.some(t => !Object.isUndefined(StoredValues.fieldOf(step, t)));
  }

  public static isAsStored(step: JsonValue): boolean {
    return StoredValues.fieldOf(step, Resources.storedHashField) === StoredValues.hashOf(step);
  }

  public static contentsOf(step: JsonValue): ReadonlySet<string> {
    const hashes = new Set<string>();
    StoredValues.collectHashes([step], hashes);
    return hashes;
  }

  public static wholeStepOf(step: JsonValue, data: ReadonlyMap<string, string>): JsonValue {
    return StoredValues.expandedDetail(step, StoredValues.unpacked(data));
  }

  public static fieldOf(value: JsonValue | undefined, name: string): JsonValue | undefined {
    return StoredValues.objectOf(value)[name];
  }

  public static hashesOf(json: string): readonly string[] {
    return [...StoredValues.kindsOf(json).keys()];
  }

  public static kindsOf(json: string): ReadonlyMap<string, string> {
    const kinds = new Map<string, string>();
    for (const detail of StoredValues.isStored(json) ? StoredValues.detailsOf(StoredValues.messageOf(json)) : [])
      for (const entry of StoredValues.listOf(StoredValues.fieldOf(detail, Resources.storedValuesField))) {
        const content = StoredValues.fieldOf(entry, Resources.contentField);
        const [field] = StoredValues.listOf(StoredValues.fieldOf(entry, Resources.pathField));
        if (Object.isString(content))
          kinds.set(content, Resources.formatStoredValueKind(String(StoredValues.fieldOf(detail, ProtocolResources.kindField)), String(field)));
      }
    return kinds;
  }

  public static restored(hash: string, packed: string): PreparedContent | null {
    const value = StoredValues.contentOf(packed, hash);
    return Object.isUndefined(value) ? null : new PreparedContent(hash, JSON.stringify(value).length, packed);
  }

  public static wholeIn(jsons: readonly string[]): ReadonlyMap<string, JsonValue> {
    const values = new Map<string, JsonValue>();
    for (const json of jsons)
      StoredValues.collectWhole(StoredValues.valueOf(json), values);
    return values;
  }

  public static packedOf(value: JsonValue): PreparedContent {
    const text = JSON.stringify(value);
    return StoredValues.packed(LongValue.hashOf(text), text);
  }

  public static async bringBackAsync(messageId: string, json: string, hash: string, content: PreparedContent | null,
    transaction: SqlTransaction): Promise<ValueReturn> {
    if (!StoredValues.hashesOf(json).includes(hash))
      return ValueReturn.Whole;
    const query = new SqlQuery(Resources.selectMessageContentIds, [JSON.stringify([hash])]);
    const isHeld = StoredValues.idsOf(await transaction.queryAsync(query)).has(hash);
    if (!isHeld) {
      if (Object.isNull(content))
        return ValueReturn.Lost;
      await transaction.executeAsync(new SqlQuery(Resources.insertMessageContent, [content.hash, content.length, content.data]));
    }
    const used = JSON.stringify([...StoredValues.idsOf(await transaction.queryAsync(query)).values()]);
    await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, used]));
    await StoredValues.keepOnlyAsync(messageId, json, transaction);
    return isHeld ? ValueReturn.Whole : ValueReturn.Back;
  }

  public static async keepOnlyAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<void> {
    const hashes = StoredValues.hashesOf(json);
    if (hashes.length === 0) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
      return;
    }
    const ids = StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [JSON.stringify(hashes)])));
    await transaction.executeAsync(new SqlQuery(Resources.deleteOtherMessageContentUses, [messageId, JSON.stringify([...ids.values()])]));
  }

  public async compactAsync(messageId: string, json: string, transaction: SqlTransaction): Promise<CompactMessage> {
    const prepared = this.prepare(json);
    return await this.storeAsync(messageId, prepared, transaction) ? prepared : new CompactMessage(json);
  }

  public mayShorten(json: string): boolean {
    return json.length >= this.threshold;
  }

  public prepare(json: string): PreparedMessage {
    const message = JsonDepth.parseValue(json);
    const details = StoredValues.detailsOf(message);
    const found = this.longValuesOf(details);
    if (found.length === 0)
      return new PreparedMessage(json);
    const contents = [...new Map(found.map(t => [t.hash, t.text]))].map(([hash, text]) => StoredValues.packed(hash, text));
    const compact = StoredValues.markedOf(StoredValues.withStored(message, details, found), json);
    return compact.length >= json.length || !StoredValues.readsBack(compact, json, contents) ? new PreparedMessage(json)
      : new PreparedMessage(compact, Buffer.byteLength(json, Resources.utf8Encoding), contents);
  }

  public async storeAsync(messageId: string, prepared: PreparedMessage, transaction: SqlTransaction): Promise<boolean> {
    if (prepared.contents.length > 0) {
      const hashes = JSON.stringify(prepared.contents.map(t => t.hash));
      const held = StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [hashes])));
      for (const content of prepared.contents)
        if (!held.has(content.hash))
          await transaction.executeAsync(new SqlQuery(Resources.insertMessageContent, [content.hash, content.length, content.data]));
      const ids = StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [hashes])));
      const used = JSON.stringify([...ids.values()]);
      await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, used]));
      if (await StoredValues.holdsAsync(prepared.contents, hashes, transaction)) {
        await transaction.executeAsync(new SqlQuery(Resources.deleteOtherMessageContentUses, [messageId, used]));
        return true;
      }
    }
    await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
    return false;
  }

  public async expandAsync(records: readonly DataRecord[], source: SqlConnection | SqlTransaction, signal?: AbortSignal,
    recovers: boolean = false): Promise<readonly DataRecord[]> {
    const marked = new Map<DataRecord, JsonValue | undefined>();
    const hashes = new Set<string>();
    for (const record of records.filter(t => t instanceof ExpandedRecord || StoredValues.hasStored(t))) {
      const value = record instanceof ExpandedRecord ? record.value : StoredValues.valueOf(record.readString(Resources.jsonColumn));
      const details = StoredValues.detailsOf(value);
      if (!details.some(t => StoredValues.isShortened(t)))
        continue;
      marked.set(record, value);
      StoredValues.collectHashes(details, hashes);
    }
    if (marked.size === 0)
      return records;
    await StepPace.hearStopAsync(signal);
    const contents = await StoredValues.readAsync([...hashes], source, recovers);
    return records.map(t => marked.has(t) ? new ExpandedRecord(t, StoredValues.expanded(marked.get(t), contents)) : t);
  }

  public static async expandDetailAsync(detail: JsonValue, transaction: SqlTransaction): Promise<JsonValue> {
    return StoredValues.expandedDetail(detail, await StoredValues.readAsync([...StoredValues.contentsOf(detail)], transaction));
  }

  private static async readAsync(hashes: readonly string[], source: SqlConnection | SqlTransaction,
    recovers: boolean = false): Promise<ReadonlyMap<string, JsonValue>> {
    return hashes.length === 0 ? new Map() : StoredValues.unpacked(StoredValues.dataOf(await StoredValues.contentRecordsAsync(hashes, source, recovers)));
  }

  private static dataOf(records: readonly DataRecord[]): ReadonlyMap<string, string> {
    return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readString(Resources.dataColumn)]));
  }

  private static unpacked(data: ReadonlyMap<string, string>): ReadonlyMap<string, JsonValue> {
    const contents = new Map<string, JsonValue>();
    for (const [hash, packed] of data) {
      const value = StoredValues.contentOf(packed, hash);
      if (!Object.isUndefined(value))
        contents.set(hash, value);
    }
    return contents;
  }

  private static contentRecordsAsync(hashes: readonly string[], source: SqlConnection | SqlTransaction, recovers: boolean): Promise<readonly DataRecord[]> {
    const query = new SqlQuery(Resources.selectMessageContentData, [JSON.stringify(hashes)]);
    if (!recovers)
      return source.queryAsync(query);
    return DatabaseDamage.recoverAsync(() => source.queryAsync(query), async () => {
      const records: DataRecord[] = [];
      for (const hash of hashes.length === 1 ? [] : hashes)
        records.push(...await StoredValues.contentRecordsAsync([hash], source, true));
      return records;
    });
  }

  private static async holdsAsync(contents: readonly PreparedContent[], hashes: string, transaction: SqlTransaction): Promise<boolean> {
    const data = StoredValues.dataOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentData, [hashes])));
    return contents.every(t => {
      const packed = data.get(t.hash);
      return !Object.isUndefined(packed) && (packed === t.data || !Object.isUndefined(StoredValues.contentOf(packed, t.hash)));
    });
  }

  private static expanded(message: JsonValue | undefined, contents: ReadonlyMap<string, JsonValue>): JsonObject {
    return Object.fromEntries(Object.entries(StoredValues.objectOf(message)).filter(([key]) => key !== Resources.storedMarksField)
      .map(([key, item]) => [key, key === ProtocolResources.detailsField && Array.isArray(item)
        ? item.map(t => StoredValues.expandedDetail(t, contents)) : item]));
  }

  private static expandedDetail(detail: JsonValue, contents: ReadonlyMap<string, JsonValue>): JsonValue {
    if (!StoredValues.isShortened(detail))
      return detail;
    const stored = StoredValues.fieldOf(detail, Resources.storedValuesField);
    let expanded: JsonValue | undefined = Object.fromEntries(Object.entries(StoredValues.objectOf(detail))
      .filter(([key]) => !Resources.storedFields.includes(key)));
    for (const entry of Array.isArray(stored) && stored.length > 0 ? stored : [stored]) {
      const path = StoredValues.fieldOf(entry, Resources.pathField);
      const content = StoredValues.fieldOf(entry, Resources.contentField);
      const value = Object.isString(content) ? contents.get(content) : undefined;
      expanded = Array.isArray(path) && !Object.isUndefined(value)
        ? StoredValues.replaced(expanded, path, 0, value) : undefined;
    }
    if (!StoredValues.isAsStored(detail))
      return StoredValues.kept(detail, Resources.unreadableField);
    return Object.isUndefined(expanded) ? StoredValues.kept(detail, Resources.missingField) : expanded;
  }

  private static hashOf(detail: JsonValue): string {
    const hashed = Object.entries(StoredValues.objectOf(detail)).filter(([key]) => key !== Resources.storedHashField);
    return LongValue.hashOf(JSON.stringify(Object.fromEntries(hashed)));
  }

  private static kept(detail: JsonValue, field: string): JsonObject {
    const place = Object.entries(StoredValues.objectOf(detail)).filter(([key]) => key === ProtocolResources.sequenceField);
    return { ...Object.fromEntries(place), [field]: detail };
  }

  private static readsBack(compact: string, json: string, contents: readonly PreparedContent[]): boolean {
    const unpacked = StoredValues.unpacked(new Map(contents.map(t => [t.hash, t.data])));
    const text = JSON.stringify(StoredValues.expanded(JsonDepth.parseValue(compact), unpacked));
    return text === json || text === json.replace(Resources.movedSequencePattern, "$1");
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

  private static packed(hash: string, text: string): PreparedContent {
    const options = { params: { [constants.ZSTD_c_compressionLevel]: Resources.storedCompressionLevel, [constants.ZSTD_c_checksumFlag]: 1 } };
    return new PreparedContent(hash, text.length, zstdCompressSync(Buffer.from(text, Resources.utf8Encoding), options).toString("hex").toUpperCase());
  }

  private static collectWhole(value: JsonValue | undefined, values: Map<string, JsonValue>): void {
    if (Object.isString(value) || Array.isArray(value))
      values.set(LongValue.hashOf(JSON.stringify(value)), value);
    if (Object.isObject(value))
      for (const item of Object.values(value))
        StoredValues.collectWhole(item, values);
  }

  private static idsOf(records: readonly DataRecord[]): ReadonlyMap<string, number> {
    return new Map(records.map(t => [t.readString(Resources.hashColumn), t.readInteger(Resources.idColumn)]));
  }

  private static withStored(message: JsonValue, details: readonly JsonValue[], found: readonly LongValue[]): JsonObject {
    const stored = details.map((detail, index) => {
      const own = found.filter(t => t.detail === index);
      if (own.length === 0)
        return detail;
      const heads = new Map(own.map(t => [JSON.stringify(t.path), t.head]));
      const entries = own.map(t => ({ [Resources.pathField]: [...t.path], [Resources.contentField]: t.hash }));
      const short: JsonObject = {
        ...Object.fromEntries(Object.entries(StoredValues.objectOf(detail)).map(([name, item]) => [name, StoredValues.withHeads(item, [name], heads)])),
        [Resources.storedValuesField]: entries,
        [Resources.storedSizeField]: JSON.stringify(detail).replace(Resources.surrogatePairPattern, Resources.space).length
      };
      return { ...short, [Resources.storedHashField]: StoredValues.hashOf(short) };
    });
    return { ...StoredValues.objectOf(message), [ProtocolResources.detailsField]: stored };
  }

  private static withHeads(value: JsonValue, path: readonly (string | number)[], heads: ReadonlyMap<string, JsonValue>): JsonValue {
    const head = heads.get(JSON.stringify(path));
    if (!Object.isUndefined(head))
      return head;
    if (Array.isArray(value))
      return value.map((t, index) => StoredValues.withHeads(t, [...path, index], heads));
    return StoredValues.isObject(value)
      ? Object.fromEntries(Object.entries(value).map(([name, t]) => [name, StoredValues.withHeads(t, [...path, name], heads)])) : value;
  }

  private static isList(value: readonly JsonValue[]): boolean {
    return value.length > 0 && (value.every(t => Object.isString(t)) || value.every(t => StoredValues.isObject(t)));
  }

  private static headOf(list: readonly JsonValue[]): JsonValue {
    const [first] = list;
    if (Object.isString(first))
      return [StoredValues.cut(first)];
    const statuses = new Set<string>();
    let hasPath = false;
    const head: JsonValue[] = [];
    for (const item of list.filter(t => StoredValues.isObject(t))) {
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

  private static replaced(value: JsonValue | undefined, path: readonly JsonValue[], index: number, item: JsonValue): JsonValue | undefined {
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

  private static contentOf(packed: string, hash: string): JsonValue | undefined {
    try {
      const text = zstdDecompressSync(Buffer.from(packed, "hex"));
      return LongValue.hashOf(text) === hash ? JsonDepth.parseValue(text.toString(Resources.utf8Encoding)) : undefined;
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

  private static collectHashes(details: readonly JsonValue[], hashes: Set<string>): void {
    for (const stored of details.map(t => StoredValues.fieldOf(t, Resources.storedValuesField)))
      for (const content of StoredValues.listOf(stored).map(t => StoredValues.fieldOf(t, Resources.contentField)))
        if (Object.isString(content))
          hashes.add(content);
  }

  private static objectOf(value: JsonValue | undefined): JsonObject {
    return StoredValues.isObject(value) ? value : {};
  }

  private static detailsOf(value: JsonValue | undefined): readonly JsonValue[] {
    return StoredValues.listOf(StoredValues.fieldOf(value, ProtocolResources.detailsField));
  }

  private static listOf(value: JsonValue | undefined): readonly JsonValue[] {
    return Array.isArray(value) ? value : [];
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
