/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { IStoredKeyHider } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { AcpTypedCall } from "./acp/acp-typed-call.js";
import { TypedCallReader } from "./typed-call.reader.js";

export class StoredKeyHider implements IStoredKeyHider {
  public hideStep(step: JsonObject): JsonObject | null {
    const payload = step[ProtocolResources.payloadField] ?? null;
    if (!TypedCallReader.isJsonObject(payload))
      return null;
    const keys = new Set<string>();
    const hidden = StoredKeyHider.hideCall(payload, step[Resources.textField] ?? null, keys);
    return StoredKeyHider.withoutRepeats(StoredKeyHider.hideCommand({ ...step, [ProtocolResources.payloadField]: hidden }, hidden, keys), keys);
  }

  public hideRequest(request: JsonObject): JsonObject | null {
    const payload = request[ProtocolResources.payloadField] ?? null;
    if (!TypedCallReader.isJsonObject(payload))
      return null;
    const keys = new Set<string>();
    const call = payload[Resources.acpToolCallField] ?? null;
    const hidden = Object.isString(payload[ProtocolResources.moduleField]) ? StoredKeyHider.hideModuleRequest(payload, keys)
      : TypedCallReader.isJsonObject(call) ? { ...payload, [Resources.acpToolCallField]: StoredKeyHider.hideCall({ ...call }, null, keys) }
      : StoredKeyHider.hideCall(payload, null, keys);
    return StoredKeyHider.withoutRepeats({ ...request, [ProtocolResources.payloadField]: hidden }, keys);
  }

  private static hideCommand(step: JsonObject, payload: JsonObject, keys: Set<string>): JsonObject {
    const command = payload[Resources.terminalCommandKey];
    if (payload[ProtocolResources.toolField] !== Resources.terminalWriteTool || !Object.isString(command) || command === Resources.terminalWriteTool
      || !Object.hasOwn(payload, Resources.acpTerminalIdField))
      return step;
    const typed = TypedCallReader.parsed(`"${command}"`);
    const hidden = StoredKeyHider.hideText(Object.isString(typed) && typed !== `"${command}"` ? typed : command, keys);
    if (hidden !== ProtocolResources.maskedText || command === hidden)
      return step;
    const text = step[Resources.textField];
    const shown = `${Resources.commandPrompt}${command}`;
    const isShown = Object.isString(text) && (text === shown || text.startsWith(`${shown}${Resources.lineSeparator}`));
    return {
      ...step, ...isShown ? { [Resources.textField]: `${Resources.commandPrompt}${hidden}${text.slice(shown.length)}` } : {},
      [ProtocolResources.payloadField]: { ...payload, [Resources.terminalCommandKey]: hidden }
    };
  }

  private static hideModuleRequest(payload: JsonObject, keys: Set<string>): JsonObject {
    const module = payload[ProtocolResources.moduleField];
    if (module !== Resources.storedKeysModule)
      return payload;
    const tool = payload[ProtocolResources.servedToolField];
    const input = payload[ProtocolResources.servedInputField];
    const labels = ProtocolResources.typedDetailLabels.get(module) ?? [];
    const details = payload[ProtocolResources.detailsField];
    return {
      ...payload,
      ...Array.isArray(details) ? { [ProtocolResources.detailsField]: details.map(t => StoredKeyHider.hideDetail(t, labels, keys)) } : {},
      ...tool === Resources.terminalWriteTool && !Object.isUndefined(input) ? { [ProtocolResources.servedInputField]: StoredKeyHider.hideKeys(input, keys) } : {}
    };
  }

  private static hideDetail(detail: JsonValue, labels: readonly string[], keys: Set<string>): JsonValue {
    if (!TypedCallReader.isJsonObject(detail))
      return detail;
    const label = detail[Resources.labelField];
    const value = detail[ProtocolResources.valueField];
    return Object.isString(label) && labels.includes(label) && Object.isString(value)
      ? { ...detail, [ProtocolResources.valueField]: StoredKeyHider.hideText(value, keys) } : detail;
  }

  private static hideCall(payload: JsonObject, title: JsonValue, keys: Set<string>): JsonObject {
    const field = StoredKeyHider.keyFieldOf(payload, title);
    const input = Object.isNull(field) ? undefined : payload[field];
    return Object.isNull(field) || Object.isUndefined(input) ? payload : { ...payload, [field]: StoredKeyHider.hideKeys(input, keys) };
  }

  private static keyFieldOf(payload: JsonObject, title: JsonValue): string | null {
    if (Object.hasOwn(payload, Resources.acpRawInputField)) {
      const call = AcpTypedCall.read({ ...Object.isString(title) ? { [Resources.titleField]: title } : {}, ...payload }, null, undefined);
      const name = call.tool[Resources.titleField];
      return call.isTyped && Object.isString(name) && StoredKeyHider.isKeyTool(TypedCallReader.nameIn(name)) ? Resources.acpRawInputField : null;
    }
    const isServed = payload[ProtocolResources.serverField] === ProtocolResources.mcpServerName;
    const message = payload[ProtocolResources.messageField];
    const tool = payload[ProtocolResources.toolField];
    const name = Object.isString(tool) ? tool : isServed && Object.isString(message) ? TypedCallReader.quotedNameIn(message) : null;
    const field = [ProtocolResources.inputField, ProtocolResources.servedInputField, ...isServed ? [ProtocolResources.argumentsField] : []]
      .find(t => Object.hasOwn(payload, t));
    if (Object.isNull(name) || Object.isUndefined(field))
      return null;
    return StoredKeyHider.isKeyTool(TypedCallReader.read(payload[field] ?? null, name).name) ? field : null;
  }

  private static isKeyTool(name: string | null): boolean {
    return !Object.isNull(name) && name.endsWith(Resources.terminalWriteTool);
  }

  private static hideKeys(input: JsonValue, keys: Set<string>): JsonValue {
    if (Object.isString(input))
      return StoredKeyHider.hideWritten(input, keys);
    if (Array.isArray(input))
      return input.map(t => StoredKeyHider.hideKeys(t, keys));
    if (!TypedCallReader.isJsonObject(input))
      return input;
    return Object.fromEntries(Object.entries(input).map(([name, value]) => [name, name === Resources.terminalKeysKey && Object.isString(value)
      ? StoredKeyHider.hideText(value, keys) : StoredKeyHider.hideKeys(value, keys)]));
  }

  private static hideWritten(text: string, keys: Set<string>): string {
    if (!Object.isObject(TypedCallReader.parsed(text)))
      return text;
    return text.replace(Resources.writtenTextPattern, (written: string, name: string | undefined, literal: string) => {
      const value = TypedCallReader.parsed(literal);
      if (!Object.isString(value))
        return written;
      const hidden = Object.isUndefined(name) ? StoredKeyHider.hideWritten(value, keys) : StoredKeyHider.hideText(value, keys);
      return hidden === value ? written : `${name ?? String.empty}${JSON.stringify(hidden)}`;
    });
  }

  private static hideText(text: string, keys: Set<string>): string {
    if (String.isNullOrWhitespace(text.replaceAll(ProtocolResources.maskedText, String.empty)))
      return text;
    keys.add(text);
    return ProtocolResources.maskedText;
  }

  private static withoutRepeats(record: JsonObject, keys: ReadonlySet<string>): JsonObject | null {
    if (keys.size === 0)
      return null;
    const forms = [...keys].map(t => t.replace(ProtocolResources.typedTextEnds, String.empty)).filter(t => t.length >= Resources.repeatedKeyLength)
      .flatMap(t => [t, StoredKeyHider.escaped(t), StoredKeyHider.escaped(StoredKeyHider.escaped(t))]);
    const ordered = [...new Set(forms)].toSorted((a, b) => b.length - a.length);
    return Object.fromEntries(Object.entries(record).map(([name, value]) => [name, StoredKeyHider.withoutRepeatsIn(name, value, ordered)]));
  }

  private static withoutRepeatsIn(name: string, value: JsonValue, forms: readonly string[]): JsonValue {
    if (Resources.storedNameFields.includes(name))
      return value;
    if (Object.isString(value))
      return TypedCallReader.nameIn(value) === value ? value : forms.reduce((text, t) => text.replaceAll(t, ProtocolResources.maskedText), value);
    if (Array.isArray(value))
      return value.map(t => StoredKeyHider.withoutRepeatsIn(String.empty, t, forms));
    return TypedCallReader.isJsonObject(value)
      ? Object.fromEntries(Object.entries(value).map(([field, t]) => [field, StoredKeyHider.withoutRepeatsIn(field, t, forms)])) : value;
  }

  private static escaped(text: string): string {
    return JSON.stringify(text).slice(1, -1);
  }
}
