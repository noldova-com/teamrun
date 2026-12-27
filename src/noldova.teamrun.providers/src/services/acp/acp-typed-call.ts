/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { AcpMcpTool } from "../../models/acp-mcp-tool.js";
import type { TypedCall } from "../../models/typed-call.js";
import { Resources } from "../../resources.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { UsageValues } from "../usage-values.js";

export class AcpTypedCall {
  public readonly tool: JsonObject;
  public readonly text: string | null;
  public readonly isUnread: boolean;
  public readonly isTyped: boolean;
  public readonly endedInput: JsonValue;

  public constructor(tool: JsonObject, text: string | null, isUnread: boolean, isTyped: boolean, endedInput: JsonValue) {
    this.tool = tool;
    this.text = text;
    this.isUnread = isUnread;
    this.isTyped = isTyped;
    this.endedInput = endedInput;
  }

  public static read(tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined, isDenied: boolean = false,
    readsFields: boolean = true): AcpTypedCall {
    const named = Object.isNull(mcp) ? AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {}) ?? AcpTypedCall.nameInScriptOf(tool)
      ?? (readsFields ? AcpTypedCall.nameByFieldsOf(tool) : null)
      : mcp.server === ProtocolResources.mcpServerName ? mcp.tool : null;
    const call = TypedCallReader.read(tool[Resources.acpRawInputField] ?? null, named, AcpTypedCall.dispatcherOf(tool, mcp, named));
    if (Object.isNull(call.name))
      return new AcpTypedCall(tool, null, false, false, tool[Resources.acpRawInputField] ?? null);
    const name = call.name;
    const status = tool[Resources.statusField];
    const isDone = status === Resources.acpCompletedStatus;
    return new AcpTypedCall({
      ...AcpTypedCall.keptOf(tool, call.input, isDone && !Object.isNull(call.text)),
      [Resources.titleField]: AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {}) ?? name,
      ...status === Resources.acpFailedStatus ? { [Resources.acpRawOutputField]: AcpTypedCall.failureOf(tool, call, isDenied) } : {},
      ...isDone && Object.isNull(call.text) ? { [Resources.acpRawOutputField]: TypedCallReader.outputOf(call, name, false, false) } : {}
    }, call.text, TypedCallReader.isUnreadPage(call), true, call.endedInput);
  }

  public static late(tool: JsonObject): AcpTypedCall {
    const kept = Object.entries(AcpTypedCall.keptOf(tool, null, false)).filter(([field]) => Resources.acpLateStepFields.includes(field));
    const output = tool[Resources.statusField] === Resources.acpFailedStatus ? { [Resources.acpRawOutputField]: Resources.typedCallFailed } : {};
    return new AcpTypedCall({ ...Object.fromEntries(kept), [Resources.titleField]: Resources.acpLateStepTitle, ...output }, null, false, true,
      Resources.unreadTypedInput);
  }

  public ended(): JsonObject {
    const kept = Object.entries(this.tool).filter(([field]) => !AcpTypedCall.isOutput(field));
    return { ...Object.fromEntries(kept), [Resources.acpRawInputField]: this.endedInput };
  }

  private static keptOf(tool: JsonObject, input: JsonValue, keepsOutput: boolean): JsonObject {
    const kept = Object.entries(tool).map(([field, value]) => ({ field, value: field === Resources.acpRawInputField ? input
      : AcpTypedCall.isOutput(field) ? keepsOutput ? value : null : AcpTypedCall.safeOf(field, value) }));
    return Object.fromEntries(kept.filter(t => !Object.isNull(t.value)).map(t => [t.field, t.value]));
  }

  private static safeOf(field: string, value: JsonValue): JsonValue {
    if (field === Resources.acpMetaField)
      return AcpTypedCall.namesIn(value);
    if (!Object.isString(value))
      return null;
    return field === Resources.acpToolCallIdField || field === Resources.titleField || Resources.acpTypedCallValues.get(field)?.includes(value) === true
      ? value : null;
  }

  private static namesIn(value: JsonValue): JsonObject | null {
    if (!TypedCallReader.isJsonObject(value))
      return null;
    const names = Object.entries(value).filter(([field]) => Resources.acpTypedMetaFields.includes(field))
      .map(([field, entry]) => ({ field, value: entry === true || Object.isString(entry) && AcpTypedCall.isToolName(entry) ? entry
        : AcpTypedCall.namesIn(entry) }))
      .filter(t => !Object.isNull(t.value));
    return names.length === 0 ? null : Object.fromEntries(names.map(t => [t.field, t.value]));
  }

  private static isToolName(text: string): boolean {
    return text === Resources.typedServer || TypedCallReader.nameIn(text) === text || Resources.typedDispatchers.some(t => t.tool === text);
  }

  private static dispatcherOf(tool: JsonObject, mcp: AcpMcpTool | null, named: string | null): string | null {
    if (!Object.isNull(mcp))
      return mcp.dispatcher;
    const own = UsageValues.fieldOf(tool, Resources.acpMetaField, Resources.xaiToolMetaField, Resources.nameField);
    if (Object.isString(own))
      return own;
    if (!Object.isNull(named))
      return Resources.grokRoutedMcpTool;
    const title = tool[Resources.titleField];
    return Object.isString(title) ? title.toLowerCase().replaceAll(" ", "_") : null;
  }

  private static nameOf(tool: JsonObject): string | null {
    const title = tool[Resources.titleField];
    return Object.isString(title) ? TypedCallReader.nameIn(title) : null;
  }

  private static nameInScriptOf(tool: JsonObject): string | null {
    const input = TypedCallReader.parsed(tool[Resources.acpRawInputField] ?? null);
    const script = TypedCallReader.isJsonObject(input) ? input[Resources.typedScriptField] : undefined;
    return Object.isString(script) ? Resources.typedScriptToolPattern.exec(script)?.[0] ?? null : null;
  }

  private static nameByFieldsOf(tool: JsonObject): string | null {
    const input = tool[Resources.acpRawInputField] ?? null;
    return TypedCallReader.isJsonObject(input) && Object.hasOwn(input, Resources.terminalIdKey) && Object.hasOwn(input, Resources.terminalKeysKey)
      ? Resources.terminalWriteTool : null;
  }

  private static isOutput(field: string): boolean {
    return field === Resources.contentField || field === Resources.acpRawOutputField;
  }

  private static failureOf(tool: JsonObject, call: TypedCall, isDenied: boolean): string {
    const texts = [tool[Resources.acpRawOutputField], tool[Resources.contentField]].flatMap(t => Object.isUndefined(t) ? [] : AcpTypedCall.textsIn(t));
    const unknown = TypedCallReader.outputOf(call, String.empty, true, isDenied);
    return texts.map(t => TypedCallReader.outputOf(call, t, true, isDenied)).find(t => t !== unknown) ?? unknown;
  }

  private static textsIn(value: JsonValue): readonly string[] {
    if (Object.isString(value))
      return [value];
    const items = Array.isArray(value) ? value : TypedCallReader.isJsonObject(value) ? Object.values(value) : [];
    return items.flatMap(t => AcpTypedCall.textsIn(t));
  }
}
