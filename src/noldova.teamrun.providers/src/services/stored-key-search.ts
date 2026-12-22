/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { JsonDepth, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { MaskedKeys } from "../models/masked-keys.js";
import { Resources } from "../resources.js";
import { TypedCallReader } from "./typed-call.reader.js";

export class StoredKeySearch {
  private readonly isTyping: boolean;

  private constructor(isTyping: boolean) {
    this.isTyping = isTyping;
  }

  public static holdsKeys(record: JsonObject): boolean {
    return new StoredKeySearch(StoredKeySearch.namesTyping(record)).isKept(record);
  }

  public static repeats(record: JsonObject, keys: readonly string[]): boolean {
    const texts = StoredKeySearch.textsIn(record);
    return keys.map(t => t.replace(ProtocolResources.typedTextEnds, String.empty)).filter(t => t.length >= Resources.repeatedKeyLength).some(t => {
      const once = StoredKeySearch.escaped(t);
      return [t, once, StoredKeySearch.escaped(once)].some(form => texts.some(text => text.includes(form)));
    });
  }

  private static textsIn(value: JsonValue): readonly string[] {
    if (Object.isString(value))
      return [value];
    return Object.isObject(value) ? Object.values(value).flatMap(t => StoredKeySearch.textsIn(t)) : [];
  }

  public static commandKeysOf(command: string): string | null {
    const keys = StoredKeySearch.parsed(`"${command}"`);
    return Object.isString(keys) && StoredKeySearch.escaped(keys) === command ? keys : null;
  }

  private isKept(value: JsonValue): boolean {
    if (Object.isString(value)) {
      const parsed = StoredKeySearch.writtenIn(value);
      return !Object.isNull(parsed) && this.isKept(parsed);
    }
    if (Array.isArray(value))
      return value.some(t => this.isKept(t));
    return TypedCallReader.isJsonObject(value) && (this.isKeptIn(value) || Object.values(value).some(t => this.isKept(t)));
  }

  private isKeptIn(record: JsonObject): boolean {
    const isCall = this.isTyping || Object.hasOwn(record, Resources.terminalIdKey);
    if (isCall && StoredKeySearch.isReadable(record[Resources.terminalKeysKey]))
      return true;
    if (record[Resources.labelField] === Resources.terminalKeysLabel && StoredKeySearch.isReadable(record[ProtocolResources.valueField]))
      return true;
    if (StoredKeySearch.isOldCommand(record))
      return true;
    return this.isTyping && Object.entries(record).some(([name, value]) => Resources.storedInputFields.includes(name) && StoredKeySearch.isUnclear(value));
  }

  private static isOldCommand(record: JsonObject): boolean {
    const command = record[Resources.terminalCommandKey];
    if (record[ProtocolResources.toolField] !== Resources.terminalWriteTool || !Object.hasOwn(record, Resources.acpTerminalIdField))
      return false;
    return Object.isString(command) ? command !== Resources.terminalWriteTool && !MaskedKeys.isHidden(StoredKeySearch.commandKeysOf(command) ?? command)
      : StoredKeySearch.isReadable(command);
  }

  private static isUnclear(input: JsonValue): boolean {
    if (Object.isString(input)) {
      const parsed = StoredKeySearch.writtenIn(input);
      return Object.isNull(parsed) ? input !== Resources.unreadTypedInput && StoredKeySearch.isReadable(input) : StoredKeySearch.isUnclear(parsed);
    }
    if (!TypedCallReader.isJsonObject(input))
      return !Object.isNull(input);
    const names = Object.keys(input);
    return !names.includes(Resources.terminalKeysKey) && !names.some(t => Resources.storedInputFields.includes(t))
      && names.some(t => !Resources.storedCallFields.includes(t) && StoredKeySearch.isReadable(input[t]));
  }

  private static isReadable(value: JsonValue | undefined): boolean {
    return Object.isString(value) ? !MaskedKeys.isHidden(value) : !Object.isUndefined(value) && !Object.isNull(value);
  }

  private static namesTyping(value: JsonValue): boolean {
    if (Object.isString(value)) {
      const parsed = StoredKeySearch.writtenIn(value);
      return Object.isNull(parsed) ? Resources.storedTypingPattern.test(value) : StoredKeySearch.namesTyping(parsed);
    }
    return Array.isArray(value) ? value.some(t => StoredKeySearch.namesTyping(t))
      : TypedCallReader.isJsonObject(value) && Object.values(value).some(t => StoredKeySearch.namesTyping(t));
  }

  private static writtenIn(text: string): JsonValue | null {
    return Resources.storedJsonPattern.test(text) ? StoredKeySearch.parsed(text) : null;
  }

  private static parsed(json: string): JsonValue | null {
    try {
      return JsonDepth.parseValue(json);
    }
    catch {
      return null;
    }
  }

  private static escaped(text: string): string {
    return JSON.stringify(text).slice(1, -1);
  }
}
