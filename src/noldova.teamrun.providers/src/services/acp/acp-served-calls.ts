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
  private readonly held: Map<string, AcpHeldCall> = new Map();
  private readonly shown: Map<string, AcpHeldCall> = new Map();
  private readonly owned: Set<string> = new Set();
  private readonly typed: Map<string, JsonObject> = new Map();
  private isExpecting: boolean = false;
  private isFollowing: boolean = false;
  private isForgetful: boolean = false;
  private hasLostTyped: boolean = false;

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
    this.isForgetful = AcpServedCalls.keep(this.served, served, name) || this.isForgetful;
    return [...this.held.values(), ...this.shown.values()]
      .filter(t => AcpServedCalls.inputsOf(t.tool).some(u => AcpServedCalls.canonical(u) === served));
  }

  public heldOf(id: string): JsonObject | undefined {
    return this.held.get(id)?.tool;
  }

  public read(id: string, tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined, isDenied: boolean, isActive: boolean): AcpTypedCall {
    const held = this.held.get(id);
    const before = Object.isUndefined(held) ? known ?? this.typed.get(id) : undefined;
    this.held.delete(id);
    this.shown.delete(id);
    const call = this.readCall(id, tool, mcp, before, held, isDenied, isActive);
    if (call.isTyped)
      this.hasLostTyped = AcpServedCalls.keep(this.typed, id, AcpServedCalls.titleOf(call.tool)) || this.hasLostTyped;
    else
      this.typed.delete(id);
    return call;
  }

  public hide(id: string, tool: JsonObject, mcp: AcpMcpTool | null, known: JsonObject | undefined): AcpTypedCall {
    if (known?.[Resources.titleField] === Resources.acpLateStepTitle)
      return AcpTypedCall.late(tool);
    const named = AcpTypedCall.read(tool, mcp, known ?? this.typed.get(id));
    const name = this.isExpecting && Object.isNull(mcp) && !named.isTyped ? AcpServedCalls.fittingNameOf(tool) : null;
    return Object.isNull(name) ? named : AcpServedCalls.hidden(tool, name, false);
  }

  public forget(id: string): void {
    this.held.delete(id);
    this.shown.delete(id);
    this.owned.delete(id);
  }

  public clear(): void {
    this.hasLostTyped ||= this.typed.size > 0;
    this.served.clear();
    this.held.clear();
    this.shown.clear();
    this.owned.clear();
    this.typed.clear();
  }

  private readCall(id: string, tool: JsonObject, mcp: AcpMcpTool | null, before: JsonObject | undefined, held: AcpHeldCall | undefined,
    isDenied: boolean, isActive: boolean): AcpTypedCall {
    const named = AcpTypedCall.read(tool, mcp, before, isDenied, !this.isExpecting);
    if (Object.isNull(mcp) && !named.isTyped && Object.isUndefined(held) && this.isLate(tool, before))
      return AcpTypedCall.late(tool);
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
    const name = AcpServedCalls.fittingNameOf(tool) ?? held?.name ?? null;
    return this.hold(new AcpHeldCall(id, tool, name), isDenied, isActive) || Object.isNull(name) ? named : AcpServedCalls.hidden(tool, name, isDenied);
  }

  private hold(call: AcpHeldCall, isDenied: boolean, isActive: boolean): boolean {
    const status = call.tool[Resources.statusField];
    if (isDenied || !isActive || status === Resources.acpFailedStatus)
      return false;
    if (status === Resources.acpCompletedStatus)
      return this.isFollowing && !this.isForgetful;
    AcpServedCalls.keep(Object.isNull(call.name) ? this.shown : this.held, call.id, call);
    return false;
  }

  private isLate(tool: JsonObject, before: JsonObject | undefined): boolean {
    return Object.isUndefined(before) ? this.hasLostTyped && tool[Resources.acpSessionUpdateField] === Resources.acpToolUpdate
      : before[Resources.titleField] === Resources.acpLateStepTitle;
  }

  private static keep<T>(entries: Map<string, T>, id: string, entry: T): boolean {
    entries.set(id, entry);
    if (entries.size <= Resources.acpMaximumPending)
      return false;
    for (const oldest of [...entries.keys()].slice(0, 1))
      entries.delete(oldest);
    return true;
  }

  private static titleOf(tool: JsonObject): JsonObject {
    return Object.fromEntries(Object.entries(tool).filter(([field]) => field === Resources.titleField));
  }

  private static hidden(tool: JsonObject, name: string, isDenied: boolean): AcpTypedCall {
    const input = AcpServedCalls.inputsOf(tool).find(t => TypedCallReader.nameFitting(t) === name && TypedCallReader.isWhole(name, t)) ?? null;
    return AcpTypedCall.read({ ...tool, [Resources.titleField]: name, [Resources.acpRawInputField]: input }, null, undefined, isDenied);
  }

  private static fittingNameOf(tool: JsonObject): string | null {
    return AcpServedCalls.inputsOf(tool).map(t => TypedCallReader.nameFitting(t)).find(t => !Object.isNull(t)) ?? null;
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
