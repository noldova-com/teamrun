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
    const name = Object.isNull(mcp) ? AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {})
      : mcp.server === ProtocolResources.mcpServerName ? mcp.tool : null;
    const call = TypedCallReader.read(tool[Resources.acpRawInputField] ?? null, name);
    if (Object.isNull(call.name))
      return new AcpTypedCall(tool, null);
    const status = tool[Resources.statusField];
    const kept = Object.entries(tool).flatMap(([field, value]) => AcpTypedCall.isOutput(field) && status !== Resources.acpCompletedStatus ? []
      : [{ field, value: AcpTypedCall.isOutput(field) ? value : field === Resources.acpRawInputField ? call.input : AcpTypedCall.hidden(value) }]);
    return new AcpTypedCall({
      ...Object.fromEntries(kept.filter(t => t.field !== Resources.acpRawInputField || !Object.isNull(t.value)).map(t => [t.field, t.value])),
      [Resources.titleField]: AcpTypedCall.nameOf(tool) ?? AcpTypedCall.nameOf(known ?? {}) ?? call.name,
      ...status === Resources.acpFailedStatus ? { [Resources.acpRawOutputField]: AcpTypedCall.failureOf(tool) } : {}
    }, call.text);
  }

  private static nameOf(tool: JsonObject): string | null {
    const title = tool[Resources.titleField];
    return Object.isString(title) ? TypedCallReader.nameIn(title) : null;
  }

  private static isOutput(field: string): boolean {
    return field === Resources.contentField || field === Resources.acpRawOutputField;
  }

  private static hidden(value: JsonValue): JsonValue {
    return Object.isString(value) ? value : TypedCallReader.read(value).input;
  }

  private static failureOf(tool: JsonObject): string {
    return [tool[Resources.acpRawOutputField], tool[Resources.contentField]].flatMap(t => Object.isUndefined(t) ? [] : AcpTypedCall.textsIn(t))
      .map(t => TypedCallReader.failureOf(t)).find(t => t !== Resources.typedCallFailed) ?? Resources.typedCallFailed;
  }

  private static textsIn(value: JsonValue): readonly string[] {
    return Object.isString(value) ? [value] : Object.isObject(value) ? Object.values(value).flatMap(t => AcpTypedCall.textsIn(t as JsonValue)) : [];
  }
}
