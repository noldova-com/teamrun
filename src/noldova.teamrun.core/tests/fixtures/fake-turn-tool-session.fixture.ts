/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { ITurnToolSession } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";

export class FakeTurnToolSession implements ITurnToolSession {
  public readonly id: string;
  public readonly scope: string;
  public readonly formerPageWorkspaces: readonly string[];
  public readonly calls: { name: string; input: JsonObject; signal: AbortSignal }[] = [];
  public ends: number = 0;
  public listed: readonly JsonObject[] | null = null;
  public reads: readonly string[] | null = null;
  public listFailure: Error | null = null;
  public listHold: { readonly reached: () => void; readonly released: Promise<void> } | null = null;

  public constructor(id: string, scope: string, formerPageWorkspaces: readonly string[] = []) {
    this.id = id;
    this.scope = scope;
    this.formerPageWorkspaces = [...formerPageWorkspaces];
  }

  public isSession(id: string): boolean {
    return this.id === id || this.formerPageWorkspaces.some(t => `${this.id} ${t}` === id);
  }

  public async listToolsAsync(): Promise<readonly JsonObject[]> {
    if (!Object.isNull(this.listHold)) {
      this.listHold.reached();
      await this.listHold.released;
    }
    if (!Object.isNull(this.listFailure))
      throw this.listFailure;
    return this.listed ?? [{ name: "teamrun_list_chats", description: this.scope }];
  }

  public callToolAsync(name: string, input: JsonObject, signal: AbortSignal): Promise<JsonObject> {
    this.calls.push({ name, input, signal });
    ChangeSignal.notify();
    return Promise.resolve({ content: [{ type: "text", text: `${this.scope} ${name}` }], isError: false });
  }

  public readTools(): readonly string[] {
    return this.reads ?? (this.listed ?? []).filter(t => FakeTurnToolSession.hintsReadOnly(t)).map(t => String(t["name"]));
  }

  private static hintsReadOnly(tool: JsonObject): boolean {
    const annotations = tool["annotations"];
    return FakeTurnToolSession.isObject(annotations) && annotations["readOnlyHint"] === true;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  public end(): void {
    this.ends += 1;
    ChangeSignal.notify();
  }
}
