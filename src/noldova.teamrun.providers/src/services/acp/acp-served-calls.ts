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
  private readonly shown: Map<string, JsonObject> = new Map();
  private readonly owned: Set<string> = new Set();
  private readonly typed: Map<string, JsonObject> = new Map();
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
    if (TypedCallReader.nameIn(name) !== name || !TypedCallReader.mayCarry(name, input))
      return [];
    const served = AcpServedCalls.canonical(input);
    this.served.set(served, name);
    if (this.served.size > Resources.acpMaximumPending) {
      this.isForgetful = true;
      AcpServedCalls.dropOldest(this.served);
    }
    return [...this.held, ...this.shown].filter(([, t]) => AcpServedCalls.inputsOf(t).some(u => AcpServedCalls.canonical(u) === served))
      .map(([id, t]) => new AcpHeldCall(id, t));
  }

  public heldOf(id: string): JsonObject | undefined {
    return this.held.get(id);
  }

  public read(id: string, tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined, isDenied: boolean, isActive: boolean): AcpTypedCall {
    const before = this.held.delete(id) ? undefined : known ?? this.typed.get(id);
    const call = this.readCall(id, tool, mcp, before, isDenied, isActive);
    if (call.isTyped)
      this.typed.set(id, Object.fromEntries(Object.entries(call.tool).filter(([field]) => field === Resources.titleField)));
    else
      this.typed.delete(id);
    this.shown.delete(id);
    if (!call.isTyped && this.isExpecting && Object.isNull(mcp) && isActive && !isDenied && AcpServedCalls.isOpen(tool))
      AcpServedCalls.keep(this.shown, id, tool);
    return call;
  }

  public hide(id: string, tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined): AcpTypedCall {
    const named = AcpTypedCall.read(tool, mcp, known ?? this.typed.get(id));
    const fitting = this.isExpecting && Object.isNull(mcp) && !named.isTyped ? AcpServedCalls.fittingOf(tool) : null;
    return Object.isNull(fitting) ? named : AcpTypedCall.read(fitting, null, undefined);
  }

  public forget(id: string): void {
    this.held.delete(id);
    this.shown.delete(id);
    this.owned.delete(id);
  }

  public clear(): void {
    this.served.clear();
    this.held.clear();
    this.shown.clear();
    this.owned.clear();
  }

  private readCall(id: string, tool: JsonObject, mcp: AcpMcpTool | null, before: JsonObject | undefined, isDenied: boolean, isActive: boolean): AcpTypedCall {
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
    const fitting = AcpServedCalls.fittingOf(tool);
    if (Object.isNull(fitting))
      return AcpTypedCall.read(tool, null, before, isDenied);
    const status = tool[Resources.statusField];
    if (status === Resources.acpCompletedStatus && isActive && !isDenied && this.isFollowing && !this.isForgetful)
      return named;
    if (isActive && !isDenied && AcpServedCalls.isOpen(tool))
      AcpServedCalls.keep(this.held, id, tool);
    return AcpTypedCall.read(fitting, null, undefined, isDenied);
  }

  private static isOpen(tool: JsonObject): boolean {
    const status = tool[Resources.statusField];
    return status !== Resources.acpCompletedStatus && status !== Resources.acpFailedStatus;
  }

  private static keep(steps: Map<string, JsonObject>, id: string, tool: JsonObject): void {
    steps.set(id, tool);
    if (steps.size > Resources.acpMaximumPending)
      AcpServedCalls.dropOldest(steps);
  }

  private static dropOldest<T>(entries: Map<string, T>): void {
    for (const oldest of [...entries.keys()].slice(0, 1))
      entries.delete(oldest);
  }

  private static fittingOf(tool: JsonObject): JsonObject | null {
    const input = AcpServedCalls.inputsOf(tool).find(t => !Object.isNull(TypedCallReader.nameFitting(t)));
    return Object.isUndefined(input) ? null
      : { ...tool, [Resources.titleField]: TypedCallReader.nameFitting(input), [Resources.acpRawInputField]: input };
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
