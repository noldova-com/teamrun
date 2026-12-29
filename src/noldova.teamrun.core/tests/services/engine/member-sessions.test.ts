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
  ChatRewindParams, ChatSessionResetParams, DetailKind, ErrorCode, EventName, Harness, KeptSession, Message, MessageAuthor, MessageListParams, MessageSendParams, type Provider,
  ProviderCreateParams, ProviderIdParams, ProviderUpdateParams, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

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
  public async saysInEachChatThatTheTeammatesOwnProviderChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    const [elsewhere, unused] = [new MovedChat(await host.createChatAsync(), moved.alice, moved.work, moved.spare),
      new MovedChat(await host.createChatAsync(), moved.alice, moved.work, moved.spare)];
    for (const other of [elsewhere, unused])
      await host.chats.addMemberAsync(other.member);
    await MemberSessionsTests.chooseAsync(host, elsewhere, moved.spare);
    for (const asked of [moved, elsewhere])
      await MemberSessionsTests.askAsync(host, asked, "ask one");
    const told = MemberSessionsTests.toldIn(host);

    let alice = moved.alice;
    for (const provider of [moved.spare, moved.work, moved.spare])
      alice = (await host.engine.updateTeammateAsync(TeammateUpdateParams.of(alice.id, { name: "Ana", providerId: provider.id, model: "fake-small" }), alice)).teammate;
    await host.engine.updateTeammateAsync(TeammateUpdateParams.of(alice.id, { providerId: moved.spare.id, effort: "high" }), alice);

    const lines = await MemberSessionsTests.changesAsync(host, moved);
    Assert.areEqual([Resources.formatSessionProviderChanged("Ana", "Spare", false), Resources.formatSessionProviderChanged("Ana", "Work", true),
      Resources.formatSessionProviderChanged("Ana", "Spare", false)].join("|"),
      lines.map(t => t.details[0]?.text).join("|"));
    Assert.areEqual(JSON.stringify({ source: "sessionChanged", teammateId: alice.id, teammateName: "Ana" }), JSON.stringify(lines[0]?.details[0]?.payload));
    const others = [await MemberSessionsTests.changesAsync(host, elsewhere), await MemberSessionsTests.changesAsync(host, unused)];
    Assert.areEqual("0,0", others.map(t => t.length).join(","));
    Assert.areEqual(lines.map(t => t.id).join(","), told.join(","));
  }

  @TestMethod
  public async leavesNoLineWhenTheTeammatesProviderCannotChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    const told = MemberSessionsTests.toldIn(host);
    const refused: ServiceException[] = [];
    host.adapter.holdTurn = async (): Promise<void> => {
      refused.push(await Assert.throwsAsync(() => host.engine.updateTeammateAsync(TeammateUpdateParams.of(moved.alice.id, { providerId: moved.spare.id }),
        moved.alice), ServiceException));
    };

    await MemberSessionsTests.askAsync(host, moved, "ask two");
    host.adapter.holdTurn = null;

    Assert.areEqual(ErrorCode.Conflict, refused[0]?.info.name);
    Assert.areEqual("0 0", `${(await MemberSessionsTests.changesAsync(host, moved)).length} ${told.length}`);
  }

  @TestMethod
  public async saysThatTheProvidersFolderOrServerAddressChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const served = new FakeProviderAdapter("served", false, false, null, null, false, null, false, false, [], true);
    host.registry.register(served);
    const provider = await host.providers.createAsync(new ProviderCreateParams("served", "Ollama", join(host.directory.path, "profiles", "served"),
      "http://127.0.0.1:11434"));
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const [asked, unused] = [new MovedChat(await host.createChatAsync(), alice, provider, provider),
      new MovedChat(await host.createChatAsync(), alice, provider, provider)];
    for (const chat of [asked, unused])
      await host.chats.addMemberAsync(chat.member);
    const told = MemberSessionsTests.toldIn(host);
    const elsewhere = join(host.directory.path, "elsewhere");

    await MemberSessionsTests.askAsync(host, asked, "ask one");
    const moved = await host.engine.updateProviderAsync(new ProviderUpdateParams(provider.id, "Ollama", provider.profileDir, null, null,
      "https://models.example.com"));
    await MemberSessionsTests.askAsync(host, asked, "ask two");
    for (const folder of [elsewhere, provider.profileDir])
      await host.engine.updateProviderAsync(new ProviderUpdateParams(provider.id, "Local", folder));
    await MemberSessionsTests.askAsync(host, asked, "ask three");
    await host.engine.updateProviderAsync(new ProviderUpdateParams(provider.id, "Renamed", provider.profileDir));

    const lines = await MemberSessionsTests.changesAsync(host, asked);
    Assert.areEqual("https://models.example.com", moved.serverAddress);
    Assert.areEqual([Resources.formatSessionProviderMoved("Alice", "Ollama", false), Resources.formatSessionProviderMoved("Alice", "Local", true)].join("|"),
      lines.map(t => t.details[0]?.text).join("|"));
    Assert.areEqual(0, (await MemberSessionsTests.changesAsync(host, unused)).length);
    Assert.areEqual(lines.map(t => t.id).join(","), told.join(","));
    Assert.areEqual("null,null,null", served.requests.map(t => String(t.resumeNativeSessionId)).join(","));
  }

  @TestMethod
  public async saysThatTheNextReplyGoesOnWhenTheAccountThatTookOverAtALimitBecomesTheTeammatesOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    const alice = await MemberSessionsTests.limitedAsync(host, moved);

    await host.engine.updateTeammateAsync(TeammateUpdateParams.of(alice.id, { providerId: moved.spare.id, model: "fake-small" }), alice);
    await MemberSessionsTests.askAsync(host, moved, "ask two");

    Assert.areEqual(Resources.formatSessionProviderChanged(alice.name, "Spare", true),
      (await MemberSessionsTests.changesAsync(host, moved)).map(t => t.details[0]?.text).join("|"));
    Assert.areEqual("work null,spare null,spare session-2", MemberSessionsTests.ranOn(host, moved));
  }

  @TestMethod
  @TestData(false, 1, "work null,spare null,work null")
  @TestData(true, 0, "work null,spare null,spare session-2")
  public async saysThatTheFolderChangedWhereTheNextReplyWouldHaveUsedTheSessionPutAside(isChosenHere: boolean, count: number, ran: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const moved = await MemberSessionsTests.arrangeAsync(host);
    await MemberSessionsTests.limitedAsync(host, moved);
    if (isChosenHere)
      await MemberSessionsTests.chooseAsync(host, moved, moved.spare);
    else
      await MemberSessionsTests.takeBackAsync(host, moved);

    await host.engine.updateProviderAsync(new ProviderUpdateParams(moved.work.id, "Work", join(host.directory.path, "elsewhere")));
    await MemberSessionsTests.askAsync(host, moved, "ask two");

    const lines = (await MemberSessionsTests.changesAsync(host, moved)).map(t => t.details[0]?.text);
    Assert.areEqual(count, lines.length);
    Assert.isTrue(lines.every(t => t === Resources.formatSessionProviderMoved(moved.alice.name, "Work", true)));
    Assert.areEqual(ran, MemberSessionsTests.ranOn(host, moved));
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
      await MemberSessionsTests.takeBackAsync(host, moved);
    }
    await MemberSessionsTests.askAsync(host, moved, "ask three");

    Assert.areEqual("work null,spare null,work session-1,spare session-2,work session-1", MemberSessionsTests.ranOn(host, moved));
    Assert.areEqual("false,false,true,true,true", MemberSessionsTests.saidIn(host, 3, "ask one", "answer one", "ask two", "part two",
      Resources.formatSustainContinued("part two")));
    Assert.areEqual("false,true,true", MemberSessionsTests.saidIn(host, 4, "ask one", "answer two", "ask three"));
    const moves = (await MemberSessionsTests.messagesAsync(host, moved)).flatMap(t => t.details)
      .filter(t => JSON.stringify(t.payload).includes(Resources.sustainSessionField));
    const notes = moves.map(t => t.text);
    Assert.areEqual([Resources.formatSustainMoved("Work", "Spare", moved.alice.name),
      Resources.formatSustainFollowed("Work", moved.alice.name), Resources.formatSustainMoved("Work", "Spare", moved.alice.name),
      Resources.formatSustainFollowed("Work", moved.alice.name)].join("|"), notes.join("|"));
    Assert.areEqual("0", moves.flatMap((t, index) => JSON.stringify(t.payload).includes(Resources.sustainSessionNew) ? [index] : []).join(","));
    Assert.areEqual("1,2,3", moves.flatMap((t, index) => JSON.stringify(t.payload).includes(Resources.sustainSessionResumed) ? [index] : []).join(","));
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
      await MemberSessionsTests.takeBackAsync(host, moved);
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

  private static async limitedAsync(host: CoreHost, moved: MovedChat): Promise<Teammate> {
    const hour = 3_600_000;
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of(moved.alice.id,
      { sustain: true, fallbacks: [new TeammateFallback(moved.spare.id, "fake-small")] }));
    host.adapter.limits.set(moved.work.id, new UsageLimit(new Date(host.timer.now() + hour).toISOString()));
    await MemberSessionsTests.askAsync(host, moved, "ask one");
    host.adapter.limits.clear();
    host.timer.jump(hour + 1);
    return alice;
  }

  private static async takeBackAsync(host: CoreHost, moved: MovedChat): Promise<void> {
    const own = moved.alice.providerId;
    await host.teammates.updateAsync(TeammateUpdateParams.of(moved.alice.id, { providerId: own }, own));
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

  private static async changesAsync(host: CoreHost, moved: MovedChat): Promise<readonly Message[]> {
    return (await MemberSessionsTests.messagesAsync(host, moved)).filter(t => MemberSessionsTests.isChange(t));
  }

  private static toldIn(host: CoreHost): readonly string[] {
    const told: string[] = [];
    host.events.subscribe({
      onEvent: event => {
        const message = event.name === EventName.MessageCreated ? Message.fromJson(event.payload) : null;
        if (!Object.isNull(message) && MemberSessionsTests.isChange(message))
          told.push(message.id);
      }
    });
    return told;
  }

  private static isChange(message: Message): boolean {
    return message.author === MessageAuthor.TeamRun && message.details.some(t => JSON.stringify(t.payload).includes('"source":"sessionChanged"'));
  }

  private static messagesAsync(host: CoreHost, moved: MovedChat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(moved.chat.id, null));
  }
}
