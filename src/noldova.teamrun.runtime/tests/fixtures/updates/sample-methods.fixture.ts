/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { ShellClients } from "@noldova/desktop.protocol";
import { RequestContext } from "@noldova/desktop.runtime";
import { MessageListParams } from "@noldova/teamrun.protocol";

import type { RecordingPartContext } from "../recording-part-context.fixture.js";

export class SampleMethods {
  private static readonly RENAMED: ReadonlyMap<string, string> = new Map([
    ["chatAddMember", "conversationAddMember"], ["chatCreate", "conversationCreate"], ["chatList", "conversationList"],
    ["chatListMembers", "conversationListMembers"], ["chatRename", "conversationRename"]
  ]);

  private readonly context: RecordingPartContext;

  public constructor(context: RecordingPartContext) {
    this.context = context;
  }

  public has(method: string): boolean {
    return !Object.isNull(this.nameOf(method));
  }

  public async callAsync(method: string, payload: JsonValue = null): Promise<JsonValue> {
    const name = this.nameOf(method);
    const handler = Object.isNull(name) ? undefined : this.context.methods.get(name);
    if (Object.isUndefined(handler))
      throw new Error(`This version has no method ${method}.`);
    return JsonReader.toJsonValue(await handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1)));
  }

  public async readAsync(method: string, payload: JsonValue = null): Promise<JsonReader> {
    return JsonReader.fromValue(await this.callAsync(method, payload), method);
  }

  public async listAsync(method: string, payload: JsonValue = null): Promise<readonly JsonReader[]> {
    const listed: JsonObject = { items: await this.callAsync(method, payload) };
    return JsonReader.fromValue(listed, method).readObjectArray("items");
  }

  public messagesAsync(chatId: string): Promise<readonly JsonReader[]> {
    return this.listAsync("messageList", new MessageListParams(chatId, null).toJson());
  }

  public async settleAsync(chatId: string): Promise<void> {
    for (;;) {
      const ended = this.context.whenWorkEnds();
      const last = (await this.messagesAsync(chatId)).at(-1);
      if (this.context.openWork.size === 0 && !Object.isNull(last?.readNullableString("endedAt") ?? null))
        return;
      await ended;
    }
  }

  private nameOf(method: string): string | null {
    const names = [method, SampleMethods.RENAMED.get(method) ?? method].map(t => `teamrun.${t}`);
    return names.find(t => this.context.methods.has(t)) ?? null;
  }
}
