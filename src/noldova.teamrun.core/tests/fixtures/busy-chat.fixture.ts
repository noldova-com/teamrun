/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import { SqlQuery } from "@noldova/context.data.sql";
import { Resources, type SteerOutcome, type TurnRequest, type TurnSteer } from "@noldova/teamrun.core";
import { ApprovalDecideParams, type Chat, ChatIdParams, ChatMemberModeParams, Harness, type Message, MessageAuthor, MessageDelivery, MessageListParams, MessageSendParams, type MessageSendResult,
  RequestedSettings, SenderEnvironment, type Teammate, TeammateCreateParams, type WaitingMessage, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "./change-signal.fixture.js";
import type { CoreHost } from "./core-host.fixture.js";
import { Listed } from "./listed.fixture.js";

export class BusyChat {
  public static readonly wake: string = "wake";
  private static readonly outsider: string = "outsider";
  private readonly host: CoreHost;
  private readonly gates: Map<string, PromiseWithResolvers<void>> = new Map();
  public readonly home: Chat;
  public readonly other: Chat;
  public readonly ada: Teammate;
  public readonly bob: Teammate;
  public steer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null = null;
  public duringTurn: ((label: string) => Promise<void>) | null = null;

  private constructor(host: CoreHost, home: Chat, other: Chat, ada: Teammate, bob: Teammate) {
    this.host = host;
    this.home = home;
    this.other = other;
    this.ada = ada;
    this.bob = bob;
  }

  public static async createAsync(host: CoreHost): Promise<BusyChat> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const addAsync = async (name: string): Promise<Teammate> => host.teammates.createAsync(new TeammateCreateParams(name, null,
      (await host.createProviderAsync("fake", name)).id, Harness.Provider, null, null));
    const chat = new BusyChat(host, await host.createChatAsync(project, "Home"), await host.createChatAsync(project, "Other"), await addAsync("Ada"),
      await addAsync("Bob"));
    host.adapter.holdTurn = (request, signal) => chat.holdAsync(request, signal);
    return chat;
  }

  public hold(label: string): () => void {
    const gate = Promise.withResolvers<void>();
    this.gates.set(label, gate);
    return () => gate.resolve();
  }

  public async startAsync(label: string): Promise<MessageSendResult> {
    const sent = await this.host.engine.sendAsync(await this.paramsOf(label, [this.ada]));
    await this.startedAsync(label);
    return sent;
  }

  public async startOutsiderAsync(requested: RequestedSettings = new RequestedSettings("fake", null, null)): Promise<void> {
    this.hold(BusyChat.outsider);
    const params = await this.host.askAsync(new MessageSendParams(this.other.id, `#${BusyChat.outsider}`, null, null),
      new RequestedSettings(requested.kind, requested.model, requested.effort), (await this.host.providerOfAsync()).id);
    if (!Object.isNull(requested.mode))
      await this.host.chats.setMemberModeAsync(new ChatMemberModeParams(this.other.id, await this.host.answererAsync(this.other.id), requested.mode));
    await this.host.engine.sendAsync(params);
    await this.startedAsync(BusyChat.outsider);
  }

  public sendFromOtherAsync(label: string, teammate: Teammate = this.ada, isWaking: boolean = false): Promise<MessageSendResult> {
    return this.host.engine.sendAsync(new MessageSendParams(this.home.id, `@${teammate.name} #${label}`, null, null, [], [teammate.id], null,
      SenderEnvironment.read(this.requestOf(BusyChat.outsider).environment), isWaking));
  }

  public sendUrgentAsync(label: string, teammates: readonly Teammate[] = [this.ada], isWaking: boolean = false,
    from: string = BusyChat.outsider): Promise<MessageSendResult> {
    return this.host.engine.sendAsync(new MessageSendParams(this.home.id, `${teammates.map(t => `@${t.name}`).join(" ")} #${label}`, null, null, [],
      teammates.map(t => t.id), null, SenderEnvironment.read(this.requestOf(from).environment), isWaking, [], true));
  }

  public async sendAllowedAsync(label: string, isUrgent: boolean = false): Promise<MessageSendResult> {
    const params = new MessageSendParams(this.home.id, `@${this.ada.name} #${label}`, null, null, [], [this.ada.id], null,
      SenderEnvironment.read(this.requestOf(BusyChat.outsider).environment), false, [], isUrgent);
    return this.host.engine.sendAllowedAsync(params, (await this.host.engine.describeSendAsync(params))?.binding ?? null);
  }

  public async allowAsync(label: string): Promise<void> {
    await this.host.until(`the card of ${label}`, async () => (await this.host.approvals.listPendingAsync((await this.replyToAsync(label)).id)).length === 1);
    const card = Listed.at(await this.host.approvals.listPendingAsync((await this.replyToAsync(label)).id), 0);
    await this.host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
  }

  public async writeAsync(label: string, delivery: MessageDelivery = MessageDelivery.Queue, teammates: readonly Teammate[] = [this.ada]): Promise<WaitingMessage> {
    return this.host.engine.addWaitingAsync(new WaitingMessageAddParams(await this.paramsOf(label, teammates), delivery));
  }

  public async addWakeAsync(id: string, source: Message, place: number | null = null, text: string | null = `#${id}`, rank: number | null = null): Promise<void> {
    const json = { id, kind: "Reply", chatId: this.home.id, sourceMessageId: source.id, watchedChatId: this.other.id, watchedIds: ["gone"], state: "Ready", text,
      hop: 1, createdAt: "t", turns: 1, ...Object.isNull(place) ? {} : { place }, ...Object.isNull(rank) ? {} : { rank } };
    await this.host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, 'Ready', ?, 't')",
      [id, this.home.id, JSON.stringify(json)]));
  }

  public async startedAsync(label: string): Promise<void> {
    await this.host.until(`the turn of ${label}`, () => this.labels().includes(label));
  }

  public async goOnAsync(): Promise<void> {
    for (let turn = 0; turn < 50; turn++) {
      await this.messagesAsync();
      await setImmediate();
    }
  }

  public async endsAsync(count: number): Promise<string> {
    await this.host.until(`${count} turns`, () => this.order().length >= count);
    this.gates.get(BusyChat.outsider)?.resolve();
    await this.host.engine.waitForIdle();
    return this.order().join();
  }

  public order(): readonly string[] {
    return this.labels().filter(t => t !== BusyChat.outsider);
  }

  public requestOf(label: string): TurnRequest {
    return Listed.at(this.host.adapter.requests.filter(t => BusyChat.labelOf(t) === label), 0);
  }

  public async toldAsync(): Promise<readonly string[]> {
    return (await this.host.messages.listAsync(new MessageListParams(this.other.id, null))).filter(t => t.author === MessageAuthor.User).slice(1)
      .map(t => t.details.map(u => u.text).join());
  }

  public async messagesAsync(): Promise<readonly Message[]> {
    return this.host.messages.listAsync(new MessageListParams(this.home.id, null));
  }

  public async rowsAsync(): Promise<string> {
    const messages = await this.messagesAsync();
    const labelOf = (id: string | null): string => messages.filter(t => t.id === id)
      .map(t => t.author === MessageAuthor.Provider ? labelOf(t.inReplyTo) : t.details[0]?.text.split("#").at(-1) ?? "").join();
    return messages.map((t, index) => `${t.sequence === index ? "" : `${t.sequence}?`}${t.author === MessageAuthor.Provider ? `${labelOf(t.inReplyTo)}>` : labelOf(t.id)}`)
      .join();
  }

  public async replyToAsync(label: string): Promise<Message> {
    const messages = await this.messagesAsync();
    const asked = messages.find(t => t.author === MessageAuthor.User && t.details[0]?.text.endsWith(`#${label}`) === true);
    return Listed.at(messages.filter(t => t.inReplyTo === asked?.id), 0);
  }

  public async waitingAsync(): Promise<string> {
    return (await this.host.engine.listWaitingAsync(new ChatIdParams(this.home.id))).messages.map(t => `${t.message.text.split("#").at(-1)}:${t.delivery}`).join();
  }

  private labels(): readonly string[] {
    return this.host.adapter.requests.map(t => BusyChat.labelOf(t));
  }

  private async holdAsync(request: TurnRequest, signal: AbortSignal): Promise<void> {
    const label = BusyChat.labelOf(request);
    const steer = this.steer;
    if (!Object.isNull(steer) && label !== BusyChat.outsider)
      this.host.adapter.lastListener?.onSteerable?.(t => ChangeSignal.after(steer(t)));
    ChangeSignal.notify();
    await this.duringTurn?.(label);
    const gate = this.gates.get(label);
    if (Object.isUndefined(gate) || signal.aborted)
      return;
    const stopped = Promise.withResolvers<void>();
    signal.addEventListener("abort", () => stopped.resolve(), { once: true });
    await Promise.race([gate.promise, stopped.promise]);
  }

  private paramsOf(label: string, teammates: readonly Teammate[]): Promise<MessageSendParams> {
    return this.host.askAsync(new MessageSendParams(this.home.id, `${teammates.map(t => `@${t.name}`).join(" ")} #${label}`, null, null, [],
      teammates.map(t => t.id)), new RequestedSettings("fake", null, null), null);
  }

  private static labelOf(request: TurnRequest): string {
    return [...request.prompt.matchAll(/#(\w+)/g)].at(-1)?.[1] ?? BusyChat.wake;
  }
}
