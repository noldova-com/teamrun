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

export class AcpTypedCall {
  public readonly tool: JsonObject;
  public readonly text: string | null;

  public constructor(tool: JsonObject, text: string | null) {
    this.tool = tool;
    this.text = text;
  }

  public static read(tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined): AcpTypedCall {
    const named = Object.isNull(mcp) ? AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {}) ?? AcpTypedCall.nameByFieldsOf(tool)
      : mcp.server === ProtocolResources.mcpServerName ? mcp.tool : null;
    const call = TypedCallReader.read(tool[Resources.acpRawInputField] ?? null, named);
    if (Object.isNull(call.name))
      return new AcpTypedCall(tool, null);
    const name = call.name;
    const status = tool[Resources.statusField];
    const isDone = status === Resources.acpCompletedStatus;
    const kept = Object.entries(tool).flatMap(([field, value]) => AcpTypedCall.isOutput(field) && (!isDone || Object.isNull(call.text)) ? []
      : [{ field, value: AcpTypedCall.isOutput(field) ? value : field === Resources.acpRawInputField ? call.input
        : TypedCallReader.withoutCopies(value, name) }]);
    return new AcpTypedCall({
      ...Object.fromEntries(kept.filter(t => t.field !== Resources.acpRawInputField || !Object.isNull(t.value)).map(t => [t.field, t.value])),
      [Resources.titleField]: AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {}) ?? name,
      ...status === Resources.acpFailedStatus ? { [Resources.acpRawOutputField]: AcpTypedCall.failureOf(tool, call) } : {},
      ...isDone && Object.isNull(call.text) ? { [Resources.acpRawOutputField]: TypedCallReader.outputOf(call, name, false) } : {}
    }, call.text);
  }

  private static nameOf(tool: JsonObject): string | null {
    const title = tool[Resources.titleField];
    return Object.isString(title) ? TypedCallReader.nameIn(title) : null;
  }

  private static nameByFieldsOf(tool: JsonObject): string | null {
    const input = tool[Resources.acpRawInputField] ?? null;
    return TypedCallReader.isJsonObject(input) && Object.hasOwn(input, Resources.terminalIdKey) && Object.hasOwn(input, Resources.terminalKeysKey)
      ? Resources.terminalWriteTool : null;
  }

  private static isOutput(field: string): boolean {
    return field === Resources.contentField || field === Resources.acpRawOutputField;
  }

  private static failureOf(tool: JsonObject, call: TypedCall): string {
    const texts = [tool[Resources.acpRawOutputField], tool[Resources.contentField]].flatMap(t => Object.isUndefined(t) ? [] : AcpTypedCall.textsIn(t));
    const unknown = TypedCallReader.outputOf(call, String.empty, true);
    return texts.map(t => TypedCallReader.outputOf(call, t, true)).find(t => t !== unknown) ?? unknown;
  }

  private static textsIn(value: JsonValue): readonly string[] {
    if (Object.isString(value))
      return [value];
    const items = Array.isArray(value) ? value : TypedCallReader.isJsonObject(value) ? Object.values(value) : [];
    return items.flatMap(t => AcpTypedCall.textsIn(t));
  }
}
