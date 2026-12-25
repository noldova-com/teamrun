/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert } from "@noldova/context.testing";
import { type ITurnListener, TurnDetail, TurnOutcome, type TurnRequest, TurnResult, type TurnWake } from "@noldova/teamrun.core";
import { type Chat, ChatIdParams, ChatMemberParams, DetailKind, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams, ObservedSettings, SenderEnvironment, type Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";

import type { AskedAcross } from "./asked-across.fixture.js";
import type { CoreHost } from "./core-host.fixture.js";
import { Listed } from "./listed.fixture.js";

export class WokenAcross {
  private readonly host: CoreHost;
  public readonly asking: Chat;
  public readonly answering: Chat;
  public readonly third: Chat;
  public readonly alice: Teammate;
  public readonly bob: Teammate;
  public readonly carol: Teammate;

  private constructor(host: CoreHost, chats: readonly Chat[], team: readonly Teammate[]) {
    this.host = host;
    this.asking = Listed.at(chats, 0);
    this.answering = Listed.at(chats, 1);
    this.third = Listed.at(chats, 2);
    this.alice = Listed.at(team, 0);
    this.bob = Listed.at(team, 1);
    this.carol = Listed.at(team, 2);
  }

  public static async createAsync(host: CoreHost): Promise<WokenAcross> {
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const chats = [await host.createChatAsync(project, "Release plan"), await host.createChatAsync(project, "Fixes"), await host.createChatAsync(project, "Checks")];
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of ["Alice", "Bob", "Carol"])
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null)));
    return new WokenAcross(host, chats, team);
  }

  public static of(host: CoreHost, asked: AskedAcross): WokenAcross {
    return new WokenAcross(host, [asked.asking, asked.answering, asked.third], [asked.alice, asked.bob, asked.carol]);
  }

  public async askAsync(sender: Teammate, from: Chat, work: ((token: string) => Promise<unknown>) | null = null, wakes: boolean = false): Promise<Message> {
    const { adapter } = this.host;
    const first = adapter.requests.length;
    this.sayNext("Asked.", "Working on it.");
    adapter.holdTurn = async request => {
      const turn = adapter.requests.indexOf(request) - first;
      if (turn === 0)
        await this.host.engine.sendAsync(new MessageSendParams(this.answering.id, "@Bob is the fix in?", null, null, [], [this.bob.id], null, SenderEnvironment.read(request.environment), wakes));
      if (turn === 1)
        await work?.(WokenAcross.tokenOf(request));
    };
    await this.host.engine.sendAsync(new MessageSendParams(from.id, `@${sender.name} ask Bob`, null, null, [], [sender.id]));
    await adapter.requested(first + 2);
    await this.host.engine.waitForIdle();
    return Listed.at(await this.bobsAsync(), -1);
  }

  public async tellAsync(text: string, ...named: readonly Teammate[]): Promise<Message> {
    await this.host.engine.sendAsync(new MessageSendParams(this.answering.id, text, null, null, [], named.map(t => t.id)));
    await this.host.engine.waitForIdle();
    return Listed.at(await this.bobsAsync(), -1);
  }

  public sayNext(...texts: readonly string[]): void {
    const { adapter } = this.host;
    adapter.turnTexts = [...adapter.requests.map(() => []), ...texts.map(t => [t])];
  }

  public async endedAsync(count: number): Promise<void> {
    await this.host.adapter.requested(count);
    await this.host.engine.waitForIdle();
    await this.host.until("the wakes' turns", async () => (await this.host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes WHERE state = 'Ready'"))).length === 0);
    await this.host.engine.waitForIdle();
  }

  public async wakeAsync(listener: ITurnListener, wake: TurnWake, text: string): Promise<void> {
    const turn = await listener.onWakeAsync(wake);
    Assert.isNotNull(turn);
    await turn.onDetailAsync(new TurnDetail(DetailKind.Text, text, null, null));
    turn.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await this.host.engine.waitForIdle();
  }

  public answersAsync(): Promise<readonly Message[]> {
    return this.host.messages.listAsync(new MessageListParams(this.answering.id, null));
  }

  public async bobsAsync(): Promise<readonly Message[]> {
    return (await this.answersAsync()).filter(t => t.author === MessageAuthor.Provider && t.teammateId === this.bob.id);
  }

  public async noticesAsync(): Promise<readonly string[]> {
    return (await this.answersAsync()).filter(t => t.author === MessageAuthor.User).map(t => Listed.at(t.details, 0).text).filter(t => t.startsWith("Your last reply had a line for "));
  }

  public async othersAsync(): Promise<string> {
    const names: string[] = [];
    for (const teammate of [this.alice, this.carol])
      if (!Object.isNull(await this.host.chats.findMemberAsync(new ChatMemberParams(this.answering.id, teammate.id)))
        || (await this.answersAsync()).some(t => t.author === MessageAuthor.Provider && t.teammateId === teammate.id))
        names.push(teammate.name);
    return names.join();
  }

  public async tasksAsync(): Promise<number> {
    return (await this.host.tasks.listAsync(new ChatIdParams(this.answering.id))).length;
  }

  private static tokenOf(request: TurnRequest): string {
    const token = SenderEnvironment.read(request.environment);
    Assert.isNotNull(token);
    return token;
  }
}
