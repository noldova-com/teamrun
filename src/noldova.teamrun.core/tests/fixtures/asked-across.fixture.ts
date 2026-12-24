/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { TurnDetail, TurnOutcome, type TurnRequest } from "@noldova/teamrun.core";
import { type Chat, ChatResponder, ChatResponderParams, DetailKind, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams, MessageStatus, RequestedSettings, SenderEnvironment, type Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "./change-signal.fixture.js";
import type { CoreHost } from "./core-host.fixture.js";
import { Listed } from "./listed.fixture.js";

export class AskedAcross {
  private readonly host: CoreHost;
  public readonly asking: Chat;
  public readonly answering: Chat;
  public readonly third: Chat;
  public readonly alice: Teammate;
  public readonly bob: Teammate;
  public readonly carol: Teammate;
  public sendsBack: boolean = false;
  public steersCarol: boolean = false;
  public steersCarolLater: boolean = false;
  public watchesFromThird: boolean = false;
  public asksDefault: boolean = false;
  public outcome: TurnOutcome = TurnOutcome.Completed;
  public laterText: string = "Nothing needs to arrive.";
  private readonly text: string;
  private readonly wakes: boolean;
  private readonly carolsEnd: PromiseWithResolvers<void> = Promise.withResolvers();
  private carolsTurn: TurnRequest | null = null;

  private constructor(host: CoreHost, text: string, wakes: boolean, chats: readonly Chat[], team: readonly Teammate[]) {
    this.host = host;
    this.text = text;
    this.wakes = wakes;
    this.asking = Listed.at(chats, 0);
    this.answering = Listed.at(chats, 1);
    this.third = Listed.at(chats, 2);
    this.alice = Listed.at(team, 0);
    this.bob = Listed.at(team, 1);
    this.carol = Listed.at(team, 2);
  }

  public static async createAsync(host: CoreHost, text: string, wakes: boolean = false): Promise<AskedAcross> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const chats = [await host.createChatAsync(project, "Release plan"), await host.createChatAsync(project, "Fixes"), await host.createChatAsync(project, "Checks")];
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of ["Alice", "Bob", "Carol"])
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return new AskedAcross(host, text, wakes, chats, team);
  }

  public async runAsync(): Promise<void> {
    const { host } = this;
    if (this.steersCarol || this.steersCarolLater || this.watchesFromThird)
      await this.startCarolAsync();
    if (this.asksDefault)
      await host.chats.setResponderAsync(new ChatResponderParams(this.answering.id,
        new ChatResponder(null, new RequestedSettings("fake", null, null, null, "bypass"), this.bob.providerId)));
    const responderId = this.asksDefault ? null : this.bob.id;
    const first = host.adapter.requests.length;
    host.adapter.turnTexts = [...Array.from({ length: first }, () => ["Ready."]), ["Asked."], [first === 0 || this.steersCarolLater ? this.text : "Looking."], [this.laterText], [this.laterText]];
    host.adapter.holdTurn = async request => {
      const turn = host.adapter.requests.indexOf(request) - first;
      if (turn === 0)
        await this.sendAsync(request, this.answering, this.asksDefault ? null : this.bob, this.wakes);
      if (turn === 1)
        await this.answerAsync(request);
      if (turn === (this.steersCarolLater ? 2 : 1) && !Object.isNull(this.carolsTurn))
        await this.takeInAsync(this.carolsTurn);
    };
    await host.engine.sendAsync(new MessageSendParams(this.asking.id, "@Alice ask Bob", null, null, [], [this.alice.id]));
    await host.until("Bob's reply", async () => (await this.answersAsync()).some(t => t.author === MessageAuthor.Provider && t.teammateId === responderId && !Object.isNull(t.endedAt)));
    await host.engine.waitForIdle();
    await host.until("the wakes' turns", async () => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes WHERE state = 'Ready'"))).length === 0);
    await host.engine.waitForIdle();
  }

  public answersAsync(): Promise<readonly Message[]> {
    return this.messagesAsync(this.answering);
  }

  public askersAsync(): Promise<readonly Message[]> {
    return this.messagesAsync(this.asking);
  }

  public thirdsAsync(): Promise<readonly Message[]> {
    return this.messagesAsync(this.third);
  }

  private async startCarolAsync(): Promise<void> {
    const { host } = this;
    const started = Promise.withResolvers<void>();
    host.adapter.turnTexts = [["Ready."]];
    host.adapter.holdTurn = request => {
      this.carolsTurn = request;
      started.resolve();
      return this.carolsEnd.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(this.third.id, "@Carol get ready", null, null, [], [this.carol.id]));
    await started.promise;
  }

  private async answerAsync(request: TurnRequest): Promise<void> {
    if (this.sendsBack)
      await this.sendAsync(request, this.asking, this.alice, false);
    this.host.adapter.outcome = this.outcome;
  }

  private async takeInAsync(from: TurnRequest): Promise<void> {
    const listener = this.host.adapter.lastListener;
    listener?.onSteerable?.(() => ChangeSignal.after(Promise.resolve(true)));
    await this.sendAsync(from, this.answering, this.bob, this.watchesFromThird, true);
    await this.host.until("Carol's message in the reply", async () => {
      const messages = await this.answersAsync();
      const asked = messages.find(t => t.sender?.teammateId === this.carol.id);
      return messages.some(t => t.inReplyTo === asked?.id && t.status === MessageStatus.Completed);
    });
    await listener?.onDetailAsync(new TurnDetail(DetailKind.Text, this.steersCarolLater ? this.laterText : this.text, null, null));
    this.carolsEnd.resolve();
  }

  private async sendAsync(from: TurnRequest, to: Chat, teammate: Teammate | null, wakes: boolean, isUrgent: boolean = false): Promise<void> {
    await this.host.engine.sendAsync(new MessageSendParams(to.id, Object.isNull(teammate) ? "Is the login fix in?" : `@${teammate.name} is the login fix in?`, null, null, [], Object.isNull(teammate) ? [] : [teammate.id], null,
      SenderEnvironment.read(from.environment), wakes, [], isUrgent));
  }

  private async messagesAsync(chat: Chat): Promise<readonly Message[]> {
    return this.host.messages.listAsync(new MessageListParams(chat.id, null));
  }
}
