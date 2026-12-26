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
import { SampleClock } from "./sample-clock.fixture.js";

export class SampleMethods {
  public static readonly BUDGET: number = 20_000;
  private static readonly RENAMED: ReadonlyMap<string, string> = new Map([
    ["chatAddMember", "conversationAddMember"], ["chatCreate", "conversationCreate"], ["chatList", "conversationList"],
    ["chatListMembers", "conversationListMembers"], ["chatRename", "conversationRename"]
  ]);

  private readonly context: RecordingPartContext;
  private readonly deadline: number;
  private readonly clock: SampleClock;

  public constructor(context: RecordingPartContext, testStarted: number = Date.now(), clock: SampleClock = new SampleClock()) {
    this.context = context;
    this.clock = clock;
    this.deadline = testStarted + SampleMethods.BUDGET;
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
      const isEnded = Object.isUndefined(last) || !Object.isNull(last.readNullableString("endedAt"));
      if (this.context.openWork.size === 0 && isEnded && !await this.isQueuedAsync(chatId))
        return;
      if (!await this.isInTimeAsync(ended))
        throw new Error(`Chat ${chatId} didn't settle within ${SampleMethods.BUDGET} ms of the test: its last message is `
          + `${last?.readString("status") ?? "missing"}, and the open work is ${[...this.context.openWork].join(", ") || "none"}.`);
    }
  }

  private async isQueuedAsync(chatId: string): Promise<boolean> {
    return this.has("waitingMessageList") && (await this.readAsync("waitingMessageList", { chatId })).readObjectArray("messages").length > 0;
  }

  private async isInTimeAsync(ended: Promise<void>): Promise<boolean> {
    const left = this.deadline - this.clock.now();
    if (left <= 0)
      return false;
    const waiting = new AbortController();
    try {
      return await Promise.race([ended.then(() => true), this.clock.waitAsync(left, waiting.signal).then(() => false)]);
    }
    finally {
      waiting.abort();
    }
  }

  private nameOf(method: string): string | null {
    const names = [method, SampleMethods.RENAMED.get(method) ?? method].map(t => `teamrun.${t}`);
    return names.find(t => this.context.methods.has(t)) ?? null;
  }
}
