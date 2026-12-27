/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { FolderState, Resources, TurnDetail, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, ChatCreateParams, ChatFolderAttachParams, ChatMember, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams,
  ChatRewindParams, ChatSessionResetParams, DetailKind, Harness, KeptSession, type Message, MessageListParams, MessageSendParams, type Provider,
  ProviderIdParams, ProviderUpdateParams, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

class MovedChat {
  public readonly chat: Chat;
  public readonly alice: Teammate;
  public readonly work: Provider;
  public readonly spare: Provider;

  public constructor(chat: Chat, alice: Teammate, work: Provider, spare: Provider) {
    this.chat = chat;
    this.alice = alice;
    this.work = work;
    this.spare = spare;
  }

  public get member(): ChatMemberParams {
    return new ChatMemberParams(this.chat.id, this.alice.id);
  }
}

@TestClass
export class MemberSessionsTests {
  private static readonly command: TurnDetail = new TurnDetail(DetailKind.Command, "npm test\nall 12 passed", null, "t1");

  @TestMethod
  public async goesOnInTheSessionOfEachProviderAndTellsItOnlyWhatWasSaidSince(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    host.adapter.turnTexts = [["answer one"], ["answer two"], ["answer three"], ["answer four"]];
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    const left = await MemberSessionsTests.sessionsAsync(host, moved);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    const there = await MemberSessionsTests.sessionsAsync(host, moved);
    await MemberSessionsTests.chooseAsync(host, moved, null);
    await MemberSessionsTests.askAsync(host, moved, "ask three");
    const back = await MemberSessionsTests.sessionsAsync(host, moved);
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask four");
    await MemberSessionsTests.askAsync(host, moved, "ask five");

    Assert.areEqual("work null,spare null,work session-1,spare session-2,spare session-2", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("null; work session-1|spare session-2; work session-1|work session-1; spare session-2", [left, there, back].join("|"));
    Assert.areEqual("false,false,true,true,true", MemberSessionsTests.saidIn(host, 2, "ask one", "answer one", "ask two", "answer two", "ask three"));
    Assert.areEqual("false,false,true,true,true", MemberSessionsTests.saidIn(host, 3, "ask two", "answer two", "ask three", "answer three", "ask four"));
    Assert.areEqual("false,false,true", MemberSessionsTests.saidIn(host, 4, "ask three", "answer four", "ask five"));
  }

  @TestMethod
  public async startsANewSessionWhenWhatWasSaidSinceDoesNotFit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "long ".repeat(Resources.joinPreambleMaximumCharacters / 4));
    await MemberSessionsTests.chooseAsync(host, moved, null);
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    Assert.areEqual("work null,spare null,work null", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("true,true", MemberSessionsTests.saidIn(host, 2, "ask one", "ask three"));
    Assert.areEqual("work session-3; spare session-2", await MemberSessionsTests.sessionsAsync(host, moved));
  }

  @TestMethod
  public async runsAKeptSessionWithTheModeTheModelAndTheFoldersTheChatHasNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "look", "all"];
    host.adapter.readOnlyModes = ["look"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.unrestrictedModes = ["all"];
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(moved.chat.id, moved.alice.id, "all"));
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(moved.chat.id, moved.alice.id, "look"));
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    const docs = join(host.directory.path, "docs");
    mkdirSync(docs);
    await host.chats.attachFolderAsync(new ChatFolderAttachParams(moved.chat.id, docs), async () => FolderState.Present);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(moved.chat.id, moved.alice.id, new ChatMemberSettings("fake-large", "high")));
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    const [first, , last] = host.adapter.requests;
    Assert.areEqual("work null,spare null,work session-1", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("all fake-small false|look fake-large true", [first, last].map(t =>
      `${t?.requested.mode} ${t?.requested.model} ${t?.workingDirectory.endsWith("docs")}`).join("|"));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsWithAHandoverWhenTheKeptSessionIsGone(isLookedUp: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.askAsync(host, moved, "long ".repeat(Resources.joinPreambleMaximumCharacters / 4));
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    host.adapter.extraDetails = [MemberSessionsTests.command];
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    host.adapter.extraDetails = [];
    await MemberSessionsTests.chooseAsync(host, moved, null);
    host.adapter.unresumable = ["session-1"];
    if (isLookedUp)
      host.adapter.hasSessionAsync = (_provider, id) => Promise.resolve(id !== "session-1");
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    const last = host.adapter.requests.at(-1);
    const sent = (isLookedUp ? last?.prompt : last?.freshPrompt) ?? String.empty;
    Assert.areEqual(isLookedUp ? "null" : "session-1", String(last?.resumeNativeSessionId));
    Assert.areEqual("true,true,true,true", ["ask one", "ask two", "all 12 passed", "ask three"].map(t => sent.includes(t)).join(","));
    Assert.areEqual("work session-4; spare session-3", await MemberSessionsTests.sessionsAsync(host, moved));
  }

  @TestMethod
  @TestData("/compact", false, "false,true,false,true")
  @TestData("/review", true, "false,true,false,true")
  @TestData("/tmp is full", false, "false,false,false,true")
  public async tellsWhatWasSaidSinceAfterACommandThatWentAloneAndNothingTwiceAfterOneInsideThePrompt(command: string, isAlone: boolean, expected: string):
    Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    if (isAlone)
      host.adapter.commandsAlone.push(command);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    await MemberSessionsTests.chooseAsync(host, moved, null);
    await MemberSessionsTests.askAsync(host, moved, command);
    await MemberSessionsTests.askAsync(host, moved, "ask three");
    await MemberSessionsTests.askAsync(host, moved, "ask four");

    Assert.areEqual("work null,spare null,work session-1,work session-1,work session-1", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual(command, host.adapter.requests[2]?.command);
    Assert.areEqual(expected, MemberSessionsTests.saidIn(host, 3, "ask one", "ask two", command, "ask three"));
    Assert.areEqual("false,false,true", MemberSessionsTests.saidIn(host, 4, "ask two", "ask three", "ask four"));
  }

  @TestMethod
  public async forgetsEverySessionOfTheTeammateWithAReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    const before = await MemberSessionsTests.sessionsAsync(host, moved);

    await host.engine.resetSessionAsync(new ChatSessionResetParams(moved.chat.id, moved.alice.id));

    Assert.areEqual("spare session-2; work session-1|null; ", [before, await MemberSessionsTests.sessionsAsync(host, moved)].join("|"));
  }

  @TestMethod
  public async keepsWithARewindOnlyTheSessionsNoRemovedReplyRanIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const states: string[] = [];
    for (const text of ["ask two", "ask one"]) {
      const moved = await MemberSessionsTests.arrangeAsync(host);
      await MemberSessionsTests.askAsync(host, moved, "ask one");
      const first = (await host.chats.findMemberAsync(moved.member))?.nativeSessionId;
      await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
      await MemberSessionsTests.askAsync(host, moved, "ask two");
      await MemberSessionsTests.rewindAsync(host, moved, text);
      const member = await host.chats.findMemberAsync(moved.member);
      await MemberSessionsTests.chooseAsync(host, moved, null);
      await MemberSessionsTests.askAsync(host, moved, "ask three");
      states.push(`${member?.nativeSessionId} ${member?.keptSessions.length} ${host.adapter.requests.at(-1)?.resumeNativeSessionId === first}`);
    }

    Assert.areEqual("null 1 true,null 0 false", states.join(","));
  }

  @TestMethod
  public async forksTheSessionARewindGoesBackToAndForgetsTheOneOfAnotherProviderBetween(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    await MemberSessionsTests.chooseAsync(host, moved, null);
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    await MemberSessionsTests.rewindAsync(host, moved, "ask two");

    const member = await host.chats.findMemberAsync(moved.member);
    Assert.areEqual("session-1", member?.forkedSession?.origin);
    Assert.areEqual(`${member?.forkedSession?.nativeSessionId} 0`, `${member?.nativeSessionId} ${member?.keptSessions.length}`);
  }

  @TestMethod
  @TestData("ask four", "ask three", true, "true true")
  @TestData("ask four", "ask three", false, "false false")
  @TestData("ask four", "long", true, "false false")
  @TestData("ask two", "ask three", true, "true true")
  public async saysBeforeARewindWhetherTheTeammateGoesOnInAKeptSession(target: string, since: string, exists: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const moved = await MemberSessionsTests.arrangeAsync(host);
    host.adapter.hasSessionAsync = () => Promise.resolve(exists);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    await MemberSessionsTests.chooseAsync(host, moved, null);
    if (target === "ask four") {
      await MemberSessionsTests.askAsync(host, moved, since === "long" ? "long ".repeat(Resources.joinPreambleMaximumCharacters / 4) : since);
      await MemberSessionsTests.askAsync(host, moved, target);
      await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    }

    const rewind = await MemberSessionsTests.rewindOfAsync(host, moved, target);
    const scope = await host.engine.rewindScopeAsync(rewind);
    const rewound = await host.engine.rewindAsync(rewind);
    await MemberSessionsTests.askAsync(host, moved, "ask five");

    Assert.areEqual(expected, `${scope.keepsSession} ${rewound.sessionKept}`);
    Assert.areEqual(scope.keepsSession, Object.isNullOrUndefined(scope.lostSessionReason));
    if (scope.keepsSession === true)
      Assert.areEqual(target === "ask four" ? "session-2" : "session-1", host.adapter.requests.at(-1)?.resumeNativeSessionId);
  }

  @TestMethod
  public async forgetsTheSessionsOfAProviderThatIsDeletedOrMovesItsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    const third = await host.createProviderAsync("fake", "Third");
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    await MemberSessionsTests.askAsync(host, moved, "ask two");
    await MemberSessionsTests.chooseAsync(host, moved, third);
    await MemberSessionsTests.askAsync(host, moved, "ask three");
    const before = (await host.chats.findMemberAsync(moved.member))?.keptSessions.map(t => t.providerId).join(",");

    await host.providers.updateAsync(new ProviderUpdateParams(moved.work.id, "Work", join(host.directory.path, "elsewhere")));
    const moving = (await host.chats.findMemberAsync(moved.member))?.keptSessions.map(t => t.providerId).join(",");
    await host.engine.deleteProviderAsync(new ProviderIdParams(moved.spare.id));
    const deleted = await host.chats.findMemberAsync(moved.member);
    await host.engine.deleteProviderAsync(new ProviderIdParams(third.id));

    Assert.areEqual([`${moved.work.id},${moved.spare.id}`, moved.spare.id].join("|"), [before, moving].join("|"));
    Assert.areEqual("session-3 0", `${deleted?.nativeSessionId} ${deleted?.keptSessions.length}`);
    Assert.areEqual("null; ", await MemberSessionsTests.sessionsAsync(host, moved));
    const ended = ["session-1", "session-2", "session-3"].map(t =>
      Resources.formatSessionEnded(moved.chat.id, moved.alice.id, t, Resources.sessionProviderResetReason));
    Assert.areEqual(ended.join("|"), host.log.lines.filter(t => t.includes(Resources.sessionProviderResetReason)).join("|"));
  }

  @TestMethod
  public async keepsTheSessionsWhenTheTeammatesOwnProviderChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    for (const provider of [moved.spare, moved.work]) {
      await host.teammates.updateAsync(TeammateUpdateParams.of(moved.alice.id, { providerId: provider.id, model: "fake-small" }));
      await MemberSessionsTests.askAsync(host, moved, "go on");
    }

    Assert.areEqual("work null,spare null,work session-1", MemberSessionsTests.ranOn(host, moved));
  }

  @TestMethod
  public async goesOnInTheEarlierSessionAfterAUsageLimitAndOnTheWayBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(moved.alice.id,
      { sustain: true, fallbacks: [new TeammateFallback(moved.spare.id, "fake-small")] }));
    const hour = 3_600_000;
    for (const text of ["ask one", "ask two"]) {
      host.adapter.turnTexts = [["part one"], ["answer one"], ["part two"], ["answer two"]];
      host.adapter.limits.set(moved.work.id, new UsageLimit(new Date(host.timer.now() + hour).toISOString()));
      await MemberSessionsTests.askAsync(host, moved, text);
      host.adapter.limits.clear();
      host.timer.jump(hour + 1);
    }
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    Assert.areEqual("work null,spare null,work session-1,spare session-2,work session-1", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("false,false,true,true,true", MemberSessionsTests.saidIn(host, 3, "ask one", "answer one", "ask two", "part two",
      Resources.formatSustainContinued("part two")));
    Assert.areEqual("false,true,true", MemberSessionsTests.saidIn(host, 4, "ask one", "answer two", "ask three"));
    const notes = (await MemberSessionsTests.messagesAsync(host, moved)).flatMap(t => t.details.map(d => d.text)).filter(t => t.startsWith("Moved to "));
    Assert.areEqual([Resources.formatSustainMoved("Fake provider", "Spare", "fake-small", "Work"),
      Resources.formatSustainReturned("Fake provider", "Work", "fake-small"), Resources.formatSustainResumed("Fake provider", "Spare", "fake-small", "Work"),
      Resources.formatSustainReturned("Fake provider", "Work", "fake-small")].join("|"), notes.join("|"));
  }

  @TestMethod
  @TestData(1, "session-2")
  @TestData(Resources.joinPreambleMaximumCharacters, "null")
  public async tellsAKeptSessionWhatTheStoppedReplyRan(length: number, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(moved.alice.id,
      { sustain: true, fallbacks: [new TeammateFallback(moved.spare.id, "fake-small")] }));
    const hour = 3_600_000;
    for (const text of ["ask one", "ask two"]) {
      host.adapter.turnTexts = [[], ["answer one"], [], ["answer two"]];
      host.adapter.limits.set(moved.work.id, new UsageLimit(new Date(host.timer.now() + hour).toISOString()));
      host.adapter.steps = [async () => {
        if (host.adapter.requests.length % 2 === 1)
          await host.adapter.lastListener?.onDetailAsync(new TurnDetail(DetailKind.Command, `npm test\n${"x".repeat(length)} all 12 passed`, null, "t1"));
      }];
      await MemberSessionsTests.askAsync(host, moved, text);
      host.adapter.limits.clear();
      host.timer.jump(hour + 1);
    }

    Assert.areEqual(`work null,spare null,work session-1,spare ${expected}`, MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("true,true,true,false", MemberSessionsTests.saidIn(host, 3, "ask two", "npm test", "all 12 passed", Resources.sustainStoppedBeforeWriting));
  }

  @TestMethod
  public async endsWellWhenAnOlderTeamRunSavedTheChatInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [dropped, old] = [await MemberSessionsTests.arrangeAsync(host), await MemberSessionsTests.arrangeAsync(host)];
    const resumed: string[] = [];
    for (const moved of [dropped, old]) {
      await MemberSessionsTests.askAsync(host, moved, "ask one");
      const first = host.adapter.requests.length;
      await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
      await MemberSessionsTests.askAsync(host, moved, "ask two");
      await MemberSessionsTests.chooseAsync(host, moved, null);
      const member = await host.chats.findMemberAsync(moved.member);
      const { keptSessions: _kept, ...stored } = member?.toJson() ?? {};
      const list = moved === old ? { keptSessions: [new KeptSession(moved.work.id, `session-${first}`).toJson()] } : {};
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chatTeammates SET json = ? WHERE chatId = ? AND teammateId = ?",
        [JSON.stringify({ ...stored, ...list }), moved.chat.id, moved.alice.id]));
      await MemberSessionsTests.askAsync(host, moved, "ask three");
      resumed.push(String(host.adapter.requests.at(-1)?.resumeNativeSessionId === `session-${first}`));
      resumed.push(MemberSessionsTests.saidIn(host, host.adapter.requests.length - 1, "ask one", "ask two", "ask three"));
    }

    Assert.areEqual("false|true,true,true|true|false,true,true", resumed.join("|"));
  }

  private static async arrangeAsync(host: CoreHost): Promise<MovedChat> {
    const count = (await host.teammates.listAsync()).length + 1;
    const suffix = count === 1 ? String.empty : ` ${count}`;
    const [work, spare] = [await host.createProviderAsync("fake", `Work${suffix}`), await host.createProviderAsync("fake", `Spare${suffix}`)];
    const name = `Alice ${count}`;
    const alice = await host.teammates.createAsync(new TeammateCreateParams(name, null, work.id, Harness.Provider, "fake-small", null));
    const moved = new MovedChat(await host.chats.createAsync(new ChatCreateParams(null, null)), alice, work, spare);
    await host.chats.addMemberAsync(moved.member);
    return moved;
  }

  private static chooseAsync(host: CoreHost, moved: MovedChat, provider: Provider | null): Promise<ChatMember> {
    return host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(moved.chat.id, moved.alice.id,
      Object.isNull(provider) ? null : new ChatMemberSettings("fake-small", null, null, provider.id)));
  }

  private static async askAsync(host: CoreHost, moved: MovedChat, text: string): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(moved.chat.id, `@${moved.alice.name} ${text}`, null, null, [], [moved.alice.id]));
    await host.engine.waitForIdle();
  }

  private static async rewindAsync(host: CoreHost, moved: MovedChat, text: string): Promise<void> {
    await host.engine.rewindAsync(await MemberSessionsTests.rewindOfAsync(host, moved, text));
  }

  private static async rewindOfAsync(host: CoreHost, moved: MovedChat, text: string): Promise<ChatRewindParams> {
    const target = (await MemberSessionsTests.messagesAsync(host, moved)).find(t => t.details.some(d => d.text.includes(text)));
    return new ChatRewindParams(moved.chat.id, target?.id ?? String.empty, false);
  }

  private static ranOn(host: CoreHost, moved: MovedChat): string {
    return host.adapter.requests.map(t => `${t.provider?.id === moved.work.id ? "work" : "spare"} ${t.resumeNativeSessionId}`).join(",");
  }

  private static saidIn(host: CoreHost, index: number, ...texts: readonly string[]): string {
    const prompt = host.adapter.requests[index]?.prompt ?? String.empty;
    return texts.map(t => String(prompt.includes(t))).join(",");
  }

  private static async sessionsAsync(host: CoreHost, moved: MovedChat): Promise<string> {
    const member = await host.chats.findMemberAsync(moved.member);
    const labelOf = (id: string | null | undefined): string => id === moved.work.id ? "work" : "spare";
    const current = Object.isNullOrUndefined(member?.nativeSessionId) ? "null" : `${labelOf(member.sessionProviderId)} ${member.nativeSessionId}`;
    return `${current}; ${member?.keptSessions.map(t => `${labelOf(t.providerId)} ${t.nativeSessionId}`).join(",")}`;
  }

  private static messagesAsync(host: CoreHost, moved: MovedChat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(moved.chat.id, null));
  }
}
