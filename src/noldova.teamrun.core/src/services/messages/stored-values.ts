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
    return Resources.storedMarkers.some(t => json.includes(t));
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
    const found = this.longValuesOf(details);
    if (found.length === 0) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
      return new CompactMessage(json);
    }
    const ids = await StoredValues.storeAsync(found, transaction);
    const used = JSON.stringify([...new Set(ids.values())]);
    await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, used]));
    const compact = StoredValues.markedOf(StoredValues.withStored(message, details, found), json);
    if (compact.length >= json.length || !await StoredValues.readsBackAsync(compact, json, transaction)) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteMessageContentUses, [messageId]));
      return new CompactMessage(json);
    }
    await transaction.executeAsync(new SqlQuery(Resources.deleteOtherMessageContentUses, [messageId, used]));
    return new CompactMessage(compact, Buffer.byteLength(json, Resources.utf8Encoding));
  }

  public async expandStepsAsync(message: JsonObject, transaction: SqlTransaction): Promise<readonly JsonValue[]> {
    const details = StoredValues.detailsOf(message);
    const hashes = new Set<string>();
    StoredValues.collectHashes(details, hashes);
    const contents = await StoredValues.readAsync([...hashes], transaction);
    return details.map(t => StoredValues.expandedDetail(t, contents));
  }

  public async replaceStepsAsync(messageId: string, message: JsonObject, storedLength: number | null, steps: ReadonlyMap<number, JsonObject>,
    transaction: SqlTransaction): Promise<CompactMessage | null> {
    const before = StoredValues.detailsOf(message);
    const whole = await this.expandStepsAsync(message, transaction);
    const replaced = before.map((t, index) => steps.get(index) ?? t);
    if (Object.isNull(storedLength))
      return new CompactMessage(JSON.stringify({ ...message, [ProtocolResources.detailsField]: replaced }));
    const found = this.longValuesOf(replaced).filter(t => steps.has(t.detail));
    await StoredValues.storeAsync(found, transaction);
    const unmarked = Object.fromEntries(Object.entries(message).filter(([key]) => key !== Resources.storedMarksField));
    const short = StoredValues.withStored(unmarked, replaced, found);
    const details = StoredValues.detailsOf(short);
    const changed = whole.map((t, index) => steps.get(index) ?? t);
    const read = await this.expandStepsAsync(short, transaction);
    if (JSON.stringify(read) !== JSON.stringify(changed)) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteUnusedMessageContents, [JSON.stringify(found.map(t => t.hash))]));
      return null;
    }
    await StoredValues.moveUsesAsync(messageId, before.filter((_, index) => steps.has(index)), details, transaction);
    if (!details.some(t => StoredValues.isShortened(t)))
      return new CompactMessage(JSON.stringify(short));
    const grown = [...steps].reduce((sum, [index, step]) => sum + StoredValues.bytesOf(step) - StoredValues.bytesOf(whole[index] ?? null), 0);
    return new CompactMessage(StoredValues.remarkedOf(short, message, changed), storedLength + grown);
  }

  public async expandAsync(records: readonly DataRecord[], transaction: SqlTransaction, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    const marked = new Map<DataRecord, JsonValue | undefined>();
    const hashes = new Set<string>();
    for (const record of records.filter(t => StoredValues.hasStored(t))) {
      const value = StoredValues.valueOf(record.readString(Resources.jsonColumn));
      const details = StoredValues.detailsOf(value);
      if (!details.some(t => StoredValues.isShortened(t)))
        continue;
      marked.set(record, value);
      StoredValues.collectHashes(details, hashes);
    }
    if (marked.size === 0)
      return records;
    await StepPace.hearStopAsync(signal);
    const contents = await StoredValues.readAsync([...hashes], transaction);
    return records.map(t => marked.has(t) ? new ExpandedRecord(t, JSON.stringify(StoredValues.expanded(marked.get(t), contents))) : t);
  }

  public static async expandDetailAsync(detail: JsonValue, transaction: SqlTransaction): Promise<JsonValue> {
    const hashes = new Set<string>();
    StoredValues.collectHashes([detail], hashes);
    return StoredValues.expandedDetail(detail, await StoredValues.readAsync([...hashes], transaction));
  }

  private static async readAsync(hashes: readonly string[], transaction: SqlTransaction): Promise<ReadonlyMap<string, JsonValue>> {
    const contents = new Map<string, JsonValue>();
    if (hashes.length === 0)
      return contents;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentData, [JSON.stringify(hashes)]))) {
      const hash = record.readString(Resources.hashColumn);
      const value = StoredValues.contentOf(record, hash);
      if (!Object.isUndefined(value))
        contents.set(hash, value);
    }
    return contents;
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
    return Object.isUndefined(expanded) || StoredValues.fieldOf(detail, Resources.storedHashField) !== StoredValues.hashOf(detail)
      ? StoredValues.unreadable(detail) : expanded;
  }

  private static hashOf(detail: JsonValue): string {
    const hashed = Object.entries(StoredValues.objectOf(detail)).filter(([key]) => key !== Resources.storedHashField);
    return LongValue.hashOf(JSON.stringify(Object.fromEntries(hashed)));
  }

  private static unreadable(detail: JsonValue): JsonObject {
    const kept = Object.entries(StoredValues.objectOf(detail)).filter(([key]) => key === ProtocolResources.sequenceField);
    return { ...Object.fromEntries(kept), [Resources.unreadableField]: detail };
  }

  private static async readsBackAsync(compact: string, json: string, transaction: SqlTransaction): Promise<boolean> {
    const message = JsonDepth.parseValue(compact);
    const hashes = new Set<string>();
    StoredValues.collectHashes(StoredValues.detailsOf(message), hashes);
    const contents = await StoredValues.readAsync([...hashes], transaction);
    return JSON.stringify(StoredValues.expanded(message, contents)) === json;
  }

  private static markedOf(message: JsonObject, json: string): string {
    const compact = JSON.stringify(message);
    const marks = Resources.searchedTexts.filter(t => t.isLostIn(compact, json)).map(t => t.mark);
    return marks.length === 0 ? compact : JSON.stringify({ ...message, [Resources.storedMarksField]: marks });
  }

  private static remarkedOf(message: JsonObject, before: JsonObject, details: readonly JsonValue[]): string {
    const compact = JSON.stringify(message);
    const whole = JSON.stringify({ ...message, [ProtocolResources.detailsField]: details });
    const marked = before[Resources.storedMarksField];
    const kept = Array.isArray(marked) && details.some(t => !Object.isUndefined(StoredValues.fieldOf(t, Resources.unreadableField))) ? marked : [];
    const marks = Resources.searchedTexts.filter(t => kept.includes(t.mark) || t.isLostIn(compact, whole)).map(t => t.mark);
    return marks.length === 0 ? compact : JSON.stringify({ ...message, [Resources.storedMarksField]: marks });
  }

  private static async moveUsesAsync(messageId: string, replaced: readonly JsonValue[], details: readonly JsonValue[], transaction: SqlTransaction): Promise<void> {
    const left = new Set<string>();
    const used = new Set<string>();
    StoredValues.collectHashes(replaced, left);
    StoredValues.collectHashes(details, used);
    const ids = StoredValues.idsOf(await transaction.queryAsync(new SqlQuery(Resources.selectMessageContentIds, [JSON.stringify([...left, ...used])])));
    const idsIn = (hashes: readonly string[]): string => JSON.stringify([...ids].filter(([hash]) => hashes.includes(hash)).map(([, id]) => id));
    await transaction.executeAsync(new SqlQuery(Resources.insertMessageContentUses, [messageId, idsIn([...used])]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteTheseMessageContentUses, [messageId, idsIn([...left].filter(t => !used.has(t)))]));
  }

  private static bytesOf(value: JsonValue): number {
    return Buffer.byteLength(JSON.stringify(value), Resources.utf8Encoding);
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

  private static contentOf(record: DataRecord, hash: string): JsonValue | undefined {
    try {
      const text = zstdDecompressSync(Buffer.from(record.readString(Resources.dataColumn), "hex"));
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
      for (const content of (Array.isArray(stored) ? stored : []).map(t => StoredValues.fieldOf(t, Resources.contentField)))
        if (Object.isString(content))
          hashes.add(content);
  }

  private static isShortened(detail: JsonValue): boolean {
    return Resources.storedFields.some(t => !Object.isUndefined(StoredValues.fieldOf(detail, t)));
  }

  private static fieldOf(value: JsonValue | undefined, name: string): JsonValue | undefined {
    return StoredValues.objectOf(value)[name];
  }

  private static objectOf(value: JsonValue | undefined): JsonObject {
    return StoredValues.isObject(value) ? value : {};
  }

  private static detailsOf(value: JsonValue | undefined): readonly JsonValue[] {
    const details = StoredValues.fieldOf(value, ProtocolResources.detailsField);
    return Array.isArray(details) ? details : [];
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
