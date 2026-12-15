/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { AcpHeldCall } from "../../models/acp-held-call.js";
import type { AcpMcpTool } from "../../models/acp-mcp-tool.js";
import { Resources } from "../../resources.js";
import { TypedCallReader } from "../typed-call.reader.js";
import { AcpTypedCall } from "./acp-typed-call.js";

export class AcpServedCalls {
  private readonly served: Map<string, string> = new Map();
  private readonly held: Map<string, JsonObject> = new Map();
  private readonly owned: Set<string> = new Set();
  private isExpecting: boolean = false;
  private isFollowing: boolean = false;
  private isForgetful: boolean = false;

  public expect(): void {
    this.isExpecting = true;
  }

  public follow(): void {
    this.isExpecting = true;
    this.isFollowing = true;
  }

  public note(name: string, input: JsonObject): readonly AcpHeldCall[] {
    if (TypedCallReader.nameIn(name) !== name)
      return [];
    const served = AcpServedCalls.canonical(input);
    this.served.set(served, name);
    if (this.served.size > Resources.acpMaximumPending) {
      this.isForgetful = true;
      AcpServedCalls.dropOldest(this.served);
    }
    return [...this.held].filter(([, t]) => AcpServedCalls.inputsOf(t).some(u => AcpServedCalls.canonical(u) === served))
      .map(([id, t]) => new AcpHeldCall(id, t));
  }

  public heldOf(id: string): JsonObject | undefined {
    return this.held.get(id);
  }

  public read(id: string, tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined, isDenied: boolean, isActive: boolean): AcpTypedCall {
    const before = this.held.delete(id) ? undefined : known;
    const named = AcpTypedCall.read(tool, mcp, before, isDenied, !this.isExpecting);
    if (!this.isExpecting || !Object.isNull(mcp) || named.isTyped && !this.owned.has(id))
      return named;
    const own = AcpServedCalls.inputsOf(tool).find(t => this.served.has(AcpServedCalls.canonical(t)));
    if (!Object.isUndefined(own)) {
      this.owned.add(id);
      const name = `${Resources.routedTeamRunToolPrefix}${this.served.get(AcpServedCalls.canonical(own))}`;
      return AcpTypedCall.read({ ...tool, [Resources.titleField]: name, [Resources.acpRawInputField]: own }, null, before, isDenied);
    }
    if (named.isTyped)
      return named;
    const fitting = AcpServedCalls.fittingNameOf(tool);
    if (Object.isNull(fitting))
      return AcpTypedCall.read(tool, null, before, isDenied);
    const status = tool[Resources.statusField];
    if (status === Resources.acpCompletedStatus && isActive && !isDenied && this.isFollowing && !this.isForgetful)
      return named;
    if (isActive && !isDenied && status !== Resources.acpCompletedStatus && status !== Resources.acpFailedStatus)
      this.hold(id, tool);
    return AcpServedCalls.hidden(tool, fitting, isDenied);
  }

  public hide(tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined): AcpTypedCall {
    const named = AcpTypedCall.read(tool, mcp, known);
    const fitting = this.isExpecting && Object.isNull(mcp) && !named.isTyped ? AcpServedCalls.fittingNameOf(tool) : null;
    return Object.isNull(fitting) ? named : AcpServedCalls.hidden(tool, fitting, false);
  }

  public forget(id: string): void {
    this.held.delete(id);
    this.owned.delete(id);
  }

  public clear(): void {
    this.served.clear();
    this.held.clear();
    this.owned.clear();
  }

  private hold(id: string, tool: JsonObject): void {
    this.held.set(id, tool);
    if (this.held.size > Resources.acpMaximumPending)
      AcpServedCalls.dropOldest(this.held);
  }

  private static dropOldest<T>(entries: Map<string, T>): void {
    for (const oldest of [...entries.keys()].slice(0, 1))
      entries.delete(oldest);
  }

  private static hidden(tool: JsonObject, name: string, isDenied: boolean): AcpTypedCall {
    return AcpTypedCall.read({ ...tool, [Resources.titleField]: name }, null, undefined, isDenied);
  }

  private static fittingNameOf(tool: JsonObject): string | null {
    return TypedCallReader.nameFitting(tool[Resources.acpRawInputField] ?? null);
  }

  private static inputsOf(tool: JsonObject): readonly JsonObject[] {
    const input = TypedCallReader.parsed(tool[Resources.acpRawInputField] ?? null);
    if (!TypedCallReader.isJsonObject(input))
      return [];
    return [input, ...Object.values(input).map(t => TypedCallReader.parsed(t)).filter(t => TypedCallReader.isJsonObject(t))];
  }

  private static canonical(value: JsonValue): string {
    return JSON.stringify(value, (_key, entry: unknown) => Object.isObject(entry) && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).toSorted(([a], [b]) => a < b ? -1 : 1)) : entry);
  }
}
