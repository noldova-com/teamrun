/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type IStoredKeyHider, StoredKeyFinding } from "@noldova/teamrun.core";
import { ApprovalKind, DetailKind, PermissionDetailKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { MaskedKeys } from "../models/masked-keys.js";
import { Resources } from "../resources.js";
import { LocalResources } from "./local/local-resources.js";
import { StoredKeySearch } from "./stored-key-search.js";
import { TypedCallReader } from "./typed-call.reader.js";

export class StoredKeyHider implements IStoredKeyHider {
  public hideStep(step: JsonObject, providerKind: string | null): StoredKeyFinding {
    const payload = step[ProtocolResources.payloadField] ?? null;
    if (!TypedCallReader.isJsonObject(payload))
      return StoredKeyHider.findingOf(step, null);
    const isOwnStep = Object.isNull(step[ProtocolResources.parentSequenceField] ?? null);
    const masked = StoredKeyHider.maskAcpStep(payload) ?? StoredKeyHider.maskPiStep(payload)
      ?? (isOwnStep && providerKind === LocalResources.kindId ? StoredKeyHider.maskLocalStep(payload) : null);
    return StoredKeyHider.findingOf(step, masked?.in(step, ProtocolResources.payloadField) ?? StoredKeyHider.maskCommandStep(step, payload));
  }

  public hideRequest(request: JsonObject): StoredKeyFinding {
    const payload = request[ProtocolResources.payloadField] ?? null;
    if (!TypedCallReader.isJsonObject(payload))
      return StoredKeyHider.findingOf(request, null);
    const nativeKind = request[ProtocolResources.nativeKindField];
    const masked = request[ProtocolResources.kindField] === ApprovalKind.Permission && nativeKind === Resources.terminalWriteAction
      ? StoredKeyHider.maskTerminalRequest(payload)
      : nativeKind === Resources.ownTerminalWriteTool ? StoredKeyHider.maskToolRequest(payload)
      : nativeKind === Resources.codexElicitationKind ? StoredKeyHider.maskCodexRequest(payload)
      : StoredKeyHider.maskAcpRequest(payload);
    return StoredKeyHider.findingOf(request, masked?.in(request, ProtocolResources.payloadField) ?? null);
  }

  private static findingOf(record: JsonObject, masked: MaskedKeys | null): StoredKeyFinding {
    const shown = masked?.record ?? record;
    const texts = masked?.texts ?? [];
    return new StoredKeyFinding(texts.length === 0 ? null : shown, StoredKeySearch.holdsKeys(shown) || StoredKeySearch.repeats(shown, texts));
  }

  private static maskAcpStep(payload: JsonObject): MaskedKeys | null {
    const input = payload[ProtocolResources.inputField];
    if (payload[ProtocolResources.toolField] !== Resources.ownTerminalWriteTool || payload[ProtocolResources.servedToolField] !== Resources.terminalWriteTool
      || !StoredKeyHider.isSame(input, payload[ProtocolResources.servedInputField]))
      return null;
    const masked = MaskedKeys.ofInput(input);
    const call = StoredKeyHider.maskAcpCall(payload, input);
    return Object.isNull(masked) || Object.isNull(call) ? null : new MaskedKeys({
      ...call.record, [ProtocolResources.inputField]: masked.record, [ProtocolResources.servedInputField]: masked.record
    }, call.texts);
  }

  private static maskPiStep(payload: JsonObject): MaskedKeys | null {
    return payload[ProtocolResources.toolField] === Resources.ownTerminalWriteTool && Object.isString(payload[ProtocolResources.toolUseIdField])
      && !Object.hasOwn(payload, ProtocolResources.servedToolField) && !Object.hasOwn(payload, Resources.acpRawInputField)
      ? StoredKeyHider.maskIn(payload, ProtocolResources.inputField) : null;
  }

  private static maskLocalStep(payload: JsonObject): MaskedKeys | null {
    return payload[ProtocolResources.toolField] === Resources.terminalWriteTool && Object.isString(payload[ProtocolResources.toolUseIdField])
      && Object.isString(payload[Resources.titleField]) && !Object.hasOwn(payload, ProtocolResources.servedToolField)
      ? StoredKeyHider.maskIn(payload, ProtocolResources.inputField) : null;
  }

  private static maskCommandStep(step: JsonObject, payload: JsonObject): MaskedKeys | null {
    const command = payload[Resources.terminalCommandKey];
    const text = step[Resources.textField];
    const isCall = step[ProtocolResources.kindField] === DetailKind.Command && payload[ProtocolResources.toolField] === Resources.terminalWriteTool
      && (Object.isString(payload[ProtocolResources.toolUseIdField]) || payload[ProtocolResources.serverField] === ProtocolResources.mcpServerName)
      && Resources.storedCommandFields.every(t => Object.hasOwn(payload, t)) && !Object.hasOwn(payload, ProtocolResources.inputField);
    if (!isCall || !Object.isString(command) || !Object.isString(text) || command === Resources.terminalWriteTool)
      return null;
    const keys = StoredKeySearch.commandKeysOf(command);
    const start = `${Resources.commandPrompt}${command}${Resources.lineSeparator}`;
    if (Object.isNull(keys) || MaskedKeys.isHidden(keys) || !text.startsWith(start))
      return null;
    return new MaskedKeys({
      ...step, [Resources.textField]: `${Resources.commandPrompt}${ProtocolResources.maskedText}${Resources.lineSeparator}${text.slice(start.length)}`,
      [ProtocolResources.payloadField]: { ...payload, [Resources.terminalCommandKey]: ProtocolResources.maskedText }
    }, [keys]);
  }

  private static maskTerminalRequest(payload: JsonObject): MaskedKeys | null {
    const details = payload[ProtocolResources.detailsField];
    if (payload[ProtocolResources.moduleField] !== Resources.terminalModule || !Array.isArray(details))
      return null;
    const [labelled, ...others] = details.filter(t => TypedCallReader.isJsonObject(t)).filter(t => t[Resources.labelField] === Resources.terminalKeysLabel);
    const masked = Object.isUndefined(labelled) || others.length > 0 ? null : StoredKeyHider.maskDetail(labelled);
    if (Object.isNull(masked))
      return null;
    const { texts } = masked;
    const shown = { ...payload, [ProtocolResources.detailsField]: details.map(t => t === labelled ? masked.record : t) };
    if (!Object.hasOwn(payload, ProtocolResources.servedToolField))
      return new MaskedKeys(shown, texts);
    const served = payload[ProtocolResources.servedToolField] === Resources.terminalWriteTool
      ? StoredKeyHider.maskIn(shown, ProtocolResources.servedInputField) : null;
    return Object.isNull(served) ? null : new MaskedKeys(served.record, [...texts, ...served.texts]);
  }

  private static maskDetail(detail: JsonObject): MaskedKeys | null {
    return detail[ProtocolResources.kindField] === PermissionDetailKind.Secret && Object.isNull(detail[ProtocolResources.valueField] ?? null)
      ? new MaskedKeys(detail, [])
      : detail[ProtocolResources.kindField] === PermissionDetailKind.Code ? MaskedKeys.ofField(detail, ProtocolResources.valueField) : null;
  }

  private static maskToolRequest(payload: JsonObject): MaskedKeys | null {
    return payload[ProtocolResources.toolField] === Resources.ownTerminalWriteTool ? StoredKeyHider.maskIn(payload, ProtocolResources.inputField) : null;
  }

  private static maskCodexRequest(payload: JsonObject): MaskedKeys | null {
    return payload[ProtocolResources.serverField] === ProtocolResources.mcpServerName && payload[ProtocolResources.messageField] === Resources.codexTerminalWriteQuestion
      ? StoredKeyHider.maskIn(payload, ProtocolResources.argumentsField) : null;
  }

  private static maskAcpRequest(payload: JsonObject): MaskedKeys | null {
    const call = payload[Resources.acpToolCallField] ?? null;
    if (!TypedCallReader.isJsonObject(call) || !Object.isString(payload[Resources.sessionIdField]) || !Array.isArray(payload[ProtocolResources.optionsField]))
      return null;
    const raw = call[Resources.acpRawInputField] ?? null;
    const isOwn = TypedCallReader.isJsonObject(raw) && StoredKeyHider.isOwnRequest(call, raw);
    return isOwn ? StoredKeyHider.maskAcpCall(call)?.in(payload, Resources.acpToolCallField) ?? null : null;
  }

  private static isOwnRequest(call: JsonObject, raw: JsonObject): boolean {
    const isRouted = !Object.isNull(StoredKeyHider.argumentsFieldOf(call, raw));
    const title = call[Resources.titleField];
    if (Object.hasOwn(call, Resources.nameField))
      return isRouted && title === Resources.antigravityTerminalWriteTitle && Object.hasOwn(call, Resources.acpArgsField)
        && !Object.hasOwn(call, Resources.acpMetaField) && StoredKeyHider.hasOnly(raw, Resources.antigravityMcpFields);
    if (!Object.hasOwn(raw, Resources.useToolNameField))
      return StoredKeyHider.isOwnTool(title) && !Object.hasOwn(call, Resources.acpMetaField);
    return isRouted && StoredKeyHider.isGrokRouter(call[Resources.acpMetaField] ?? null) && StoredKeyHider.hasOnly(raw, Resources.useToolFields)
      && [raw[Resources.useToolNameField], Resources.grokRoutedMcpTool].includes(title);
  }

  private static isGrokRouter(meta: JsonValue): boolean {
    if (!TypedCallReader.isJsonObject(meta) || !StoredKeyHider.hasOnly(meta, Resources.grokRouterMetaFields))
      return false;
    const tool = meta[Resources.xaiToolMetaField] ?? null;
    return TypedCallReader.isJsonObject(tool) && tool[Resources.nameField] === Resources.grokRoutedMcpTool;
  }

  private static hasOnly(record: JsonObject, fields: readonly string[]): boolean {
    return Object.keys(record).every(t => fields.includes(t));
  }

  private static maskAcpCall(call: JsonObject, input?: JsonValue): MaskedKeys | null {
    const raw = call[Resources.acpRawInputField] ?? null;
    if (!Object.isString(call[Resources.acpToolCallIdField]) || !TypedCallReader.isJsonObject(raw))
      return null;
    const field = StoredKeyHider.argumentsFieldOf(call, raw);
    const sent = Object.isNull(field) ? raw : raw[field];
    if (!Object.isUndefined(input) && !StoredKeyHider.isSame(input, sent))
      return null;
    const masked = Object.isNull(field) ? MaskedKeys.ofInput(raw) : StoredKeyHider.maskIn(raw, field);
    if (Object.isNull(masked) || !Object.hasOwn(call, Resources.acpArgsField))
      return masked?.in(call, Resources.acpRawInputField) ?? null;
    return StoredKeyHider.isSame(raw, call[Resources.acpArgsField])
      ? new MaskedKeys({ ...call, [Resources.acpArgsField]: masked.record, [Resources.acpRawInputField]: masked.record }, masked.texts) : null;
  }

  private static argumentsFieldOf(call: JsonObject, raw: JsonObject): string | null {
    if (call[Resources.nameField] === Resources.antigravityMcpToolName)
      return raw[Resources.antigravityMcpServerField] === ProtocolResources.mcpServerName && raw[Resources.antigravityMcpToolField] === Resources.terminalWriteTool
        ? Resources.antigravityMcpArgumentsField : null;
    return StoredKeyHider.isOwnTool(raw[Resources.useToolNameField]) && !Object.hasOwn(raw, Resources.useToolFileField) ? Resources.useToolInputField : null;
  }

  private static isOwnTool(name: JsonValue | undefined): boolean {
    return Object.isString(name) && Resources.acpTeamRunToolPattern.exec(name)?.[1] === Resources.terminalWriteTool;
  }

  private static maskIn(record: JsonObject, field: string): MaskedKeys | null {
    return MaskedKeys.ofInput(record[field])?.in(record, field) ?? null;
  }

  private static isSame(one: JsonValue | undefined, other: JsonValue | undefined): boolean {
    return JSON.stringify(one) === JSON.stringify(other);
  }
}
