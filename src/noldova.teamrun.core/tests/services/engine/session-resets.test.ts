/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ITurnListener, ParticipantContext, Resources, TurnOutcome, TurnResult, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import {
  ChatIdParams, ChatSessionResetParams, ChatMemberParams, ChatRewindParams, DetailKind, ErrorCode, EventName, Harness, type Message, MessageAuthor, MessageIdParams,
  MessageListParams, MessageSendParams, MethodName, ObservedSettings, ReplyAction, Request, RequestedSettings, Resources as ProtocolResources, type Response, SenderEnvironment,
  type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class SessionResetsTests {
  private static readonly hour: number = 3_600_000;

  @TestMethod
  public async resetsATeammatesSessionSoItsNextTurnStartsANewSessionWithNoEarlierMessageAndPostsADivider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    await SessionResetsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    await SessionResetsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    const before = host.listener.count(EventName.MessageCreated);

    const response = await SessionResetsTests.dispatchAsync(host, new ChatSessionResetParams(chat.id, alice.id));
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);
    await SessionResetsTests.askAsync(host, chat.id, "@Alice go on", alice);
    const divider = (await SessionResetsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);
    const fresh = host.adapter.requests[2];

    Assert.isFalse(response.hasErrors, response.info?.message);
    Assert.isNull(member?.nativeSessionId ?? null);
    Assert.areEqual("null,session-1,null,session-3", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.isFalse(fresh?.prompt.includes("release notes") ?? true, fresh?.prompt);
    Assert.isFalse(fresh?.prompt.includes("shorten") ?? true, fresh?.prompt);
    Assert.isTrue(fresh?.prompt.includes("plan the migration") ?? false, fresh?.prompt);
    Assert.areEqual(JSON.stringify({ source: ProtocolResources.sessionResetSource, teammateId: alice.id, teammateName: "Alice", byTeammateId: null, byName: null }),
      JSON.stringify(divider?.details[0]?.payload));
    Assert.areEqual(`${DetailKind.Note} ${Resources.formatSessionReset("Alice", null)}`, `${divider?.details[0]?.kind} ${divider?.details[0]?.text}`);
    Assert.areEqual(divider?.id, JsonReader.fromValue(response.payload).readNonBlankString(ProtocolResources.idField));
    Assert.isTrue(host.listener.count(EventName.MessageCreated) > before);
  }

  @TestMethod
  public async refusesAResetMeantForASessionItsTeammateHasSinceLeftSoAnOldFailedReplyCannotEndANewerOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const group = await host.createChatAsync();
    const solo = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    await SessionResetsTests.askAsync(host, group.id, "@Alice write the release notes", alice);
    await SessionResetsTests.sendAsync(host, solo.id, "Write the summary", "fake", (await host.providerOfAsync()).id);
    const sessionOf = async (chatId: string): Promise<string> =>
      String((await SessionResetsTests.chatAsync(host, chatId)).findLast(t => t.author === MessageAuthor.Provider)?.provenance?.nativeSessionId);
    const [aliceSession, soloSession] = [await sessionOf(group.id), await sessionOf(solo.id)];
    const reset = async (chatId: string, teammateId: string | null, session: string): Promise<string> =>
      String((await SessionResetsTests.dispatchAsync(host, new ChatSessionResetParams(chatId, teammateId, null, session))).info?.name ?? "reset");

    const gone = [await reset(group.id, alice.id, "session-gone"), await reset(solo.id, null, "session-gone")];
    const kept = `${String((await host.chats.findMemberAsync(new ChatMemberParams(group.id, alice.id)))?.nativeSessionId)},`
      + String((await host.chats.listMembersAsync(new ChatIdParams(solo.id)))[0]?.nativeSessionId);
    const current = [await reset(group.id, alice.id, aliceSession), await reset(solo.id, null, soloSession)];
    const twice = [await reset(group.id, alice.id, aliceSession), await reset(solo.id, null, soloSession)];
    await SessionResetsTests.askAsync(host, group.id, "@Alice plan the migration", alice);
    const newer = await reset(group.id, alice.id, aliceSession);

    Assert.areEqual(`${ErrorCode.Conflict},${ErrorCode.Conflict}`, gone.join(","));
    Assert.areEqual(`${aliceSession},${soloSession}`, kept);
    Assert.areEqual("reset,reset", current.join(","));
    Assert.areEqual(`${ErrorCode.Conflict},${ErrorCode.Conflict}`, twice.join(","));
    Assert.areNotEqual(aliceSession, await sessionOf(group.id));
    Assert.areEqual(ErrorCode.Conflict, newer);
  }

  @TestMethod
  public async keepsASessionItsProviderCouldNotOpenTriesItAgainAndOffersANewOneTheSecondTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    const errorAsync = async (text: string): Promise<string> => {
      await SessionResetsTests.askAsync(host, chat.id, `@Alice ${text}`, alice);
      const error = (await SessionResetsTests.chatAsync(host, chat.id)).at(-1)?.details.find(t => t.kind === DetailKind.Error);
      return `${error?.text}|${JSON.stringify(error?.payload)}`;
    };
    const sessionAsync = async (): Promise<string> =>
      String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.nativeSessionId);
    await SessionResetsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.unopened = "The provider gave no answer.";
    host.adapter.action = ReplyAction.SignIn;
    const signedOut = await errorAsync("sign in");
    host.adapter.action = null;

    const first = await errorAsync("shorten them");
    const second = await errorAsync("translate them");
    const kept = await sessionAsync();
    host.adapter.unopened = null;
    await SessionResetsTests.askAsync(host, chat.id, "@Alice go on", alice);
    const told = String(host.adapter.requests.at(-1)?.prompt);
    const after = await sessionAsync();
    host.adapter.unopened = "The provider gave no answer.";
    const later = await errorAsync("once more");
    const response = await SessionResetsTests.dispatchAsync(host, new ChatSessionResetParams(chat.id, alice.id, null, "session-1"));

    const session = { nativeSessionId: "session-1" };
    const offered = JSON.stringify({ action: ReplyAction.NewSession, ...session });
    Assert.areEqual(`The provider gave no answer.|${JSON.stringify({ action: ReplyAction.SignIn, ...session })}`, signedOut);
    Assert.areEqual(`${Resources.formatTurnFailedAgain("The provider gave no answer.")}|${offered}`, first);
    Assert.areEqual(first, second);
    Assert.areEqual("session-1,session-1", [kept, after].join(","));
    Assert.areEqual("null,session-1,session-1,session-1,session-1,session-1", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.isTrue(["sign in", "shorten them", "translate them", "go on"].every(t => told.includes(t)), told);
    Assert.areEqual(`${Resources.formatTurnFailed("The provider gave no answer.")}|${JSON.stringify(session)}`, later);
    Assert.isFalse(response.hasErrors, response.info?.message);
  }

  @TestMethod
  public async refusesAResetForASessionThatTheLastFailedReplyNeverNamed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    await SessionResetsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.failBeforeStart = true;
    await SessionResetsTests.askAsync(host, chat.id, "@Alice shorten them", alice);

    const response = await SessionResetsTests.dispatchAsync(host, new ChatSessionResetParams(chat.id, alice.id, null, "session-1"));
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.areEqual(ErrorCode.Conflict, response.info?.name);
    Assert.areEqual("session-1", member?.nativeSessionId);
  }

  @TestMethod
  public async keepsAResetWhenAnotherLandsWhileItsFreshTurnRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Write the release notes", null, null), settings, provider));
    await host.engine.waitForIdle();
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 2 ? gate.promise : Promise.resolve();

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Plan the migration", null, null), settings, provider));
    await host.adapter.requested(2);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    gate.resolve();
    await host.engine.waitForIdle();
    const [reset] = await host.chats.listMembersAsync(new ChatIdParams(chat.id));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go on", null, null), settings, provider));
    await host.engine.waitForIdle();

    Assert.isDefined(reset);
    Assert.isNull(reset.nativeSessionId);
    Assert.areEqual("null,null,null", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
  }

  @TestMethod
  public async resumesNoSessionFromBeforeAResetAfterARewindToAMessageStoppedUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Write the release notes", null, null), settings, provider));
    await host.engine.waitForIdle();
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;
    const stopped = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Plan the migration", null, null), settings, provider));
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(stopped.replies[0]?.id ?? ""));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, stopped.sent.id, false));
    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, stopped.sent.id, false));
    const [member] = await host.chats.listMembersAsync(new ChatIdParams(chat.id));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Plan the release", null, null), settings, provider));
    await host.engine.waitForIdle();

    Assert.isNull(scope.keepsSession);
    Assert.isFalse(rewound.sessionKept);
    Assert.isDefined(member);
    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([member.nativeSessionId, member.forkedSession]));
    Assert.areEqual("null,null,null", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.isFalse(host.adapter.requests[2]?.prompt.includes("Write the release notes") ?? true);
  }

  @TestMethod
  public async forksTheSessionAfterARewindToAMessageBeforeItsReset(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const provider = (await host.providerOfAsync()).id;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Write the release notes", null, null), settings, provider));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Shorten them", null, null), settings, provider));
    await host.engine.waitForIdle();
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));

    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    const [member] = await host.chats.listMembersAsync(new ChatIdParams(chat.id));

    Assert.isTrue(rewound.sessionKept);
    Assert.areEqual("turn-1", member?.forkedSession?.resumeAt);
  }

  @TestMethod
  public async resetsTheAnsweringTeammatesSessionAndResumesTheNewOneAfterward(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const send = async (text: string): Promise<void> => {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    };
    await send("Write the release notes");
    await send("Shorten them");

    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    const [member] = await host.chats.listMembersAsync(new ChatIdParams(chat.id));
    await send("Plan the migration");
    await send("Go on");
    const fresh = host.adapter.requests[2];

    Assert.isDefined(member);
    Assert.isNull(member.nativeSessionId);
    Assert.areEqual("null,session-1,null,session-3", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
    Assert.isFalse(fresh?.prompt.includes("release notes") ?? true, fresh?.prompt);
    Assert.areEqual(Resources.formatSessionReset("Helper", null), (await SessionResetsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun)?.details[0]?.text);
  }

  @TestMethod
  public async dropsTheSessionOfATurnThatRunsWhileTheResetLandsAndKeepsTheFreshOneOfATurnThatStartsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    const bob = await SessionResetsTests.teammateAsync(host, "Bob");
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob review it", null, null, [], [alice.id, bob.id]));
    await host.adapter.requested(1);

    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, bob.id));
    gate.resolve();
    await host.engine.waitForIdle();
    const members = [await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)),
      await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id))];
    await SessionResetsTests.askAsync(host, chat.id, "@Alice @Bob next", alice, bob);

    Assert.areEqual("null,session-2", members.map(t => String(t?.nativeSessionId ?? null)).join(","));
    Assert.areEqual(4, host.adapter.requests.length);
    Assert.isNull(host.adapter.requests[1]?.resumeNativeSessionId ?? null);
    Assert.areEqual("null,session-2", host.adapter.requests.slice(2).map(t => String(t.resumeNativeSessionId)).join(","));
  }

  @TestMethod
  public async letsATeammateResetAnotherFromItsTurnNamingItInTheDividerAndRefusesAnotherChatAnEndedTurnAndAnOutsider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    const bob = await SessionResetsTests.teammateAsync(host, "Bob");
    const carol = await SessionResetsTests.teammateAsync(host, "Carol");
    await SessionResetsTests.askAsync(host, chat.id, "@Bob draft it", bob);
    const results: Message[] = [];
    const refusals: (string | undefined)[] = [];
    let token: string | null = null;
    host.adapter.holdTurn = async request => {
      token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token) || request.instructions?.startsWith("Alice") !== true)
        return;
      results.push(await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, bob.id, token)));
      for (const params of [new ChatSessionResetParams(other.id, bob.id, token), new ChatSessionResetParams(chat.id, carol.id, token),
        new ChatSessionResetParams(chat.id, "nobody", token)])
        refusals.push((await SessionResetsTests.dispatchAsync(host, params)).info?.name);
    };

    await SessionResetsTests.askAsync(host, chat.id, "@Alice tidy up", alice);
    const ended = await SessionResetsTests.dispatchAsync(host, new ChatSessionResetParams(chat.id, bob.id, token ?? "ended"));

    Assert.areEqual(JSON.stringify({ source: ProtocolResources.sessionResetSource, teammateId: bob.id, teammateName: "Bob", byTeammateId: alice.id, byName: "Alice" }),
      JSON.stringify(results[0]?.details[0]?.payload));
    Assert.areEqual(Resources.formatSessionReset("Bob", "Alice"), results[0]?.details[0]?.text);
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.NotFound].join(","), refusals.join(","));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info?.name);
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId ?? null);
  }

  @TestMethod
  public async continuesATurnThatRunsWhileTheResetLandsAfterAUsageLimitWithNothingFromBeforeItAndSavesNoSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", work.id, Harness.Provider, null, null));
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id,
      { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    await SessionResetsTests.askAsync(host, chat.id, "@Bob write the release notes", bob);
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (): Promise<void> => {
      host.adapter.holdTurn = null;
      await gate.promise;
    };
    host.adapter.limits.set(work.id, new UsageLimit(new Date(SessionResetsTests.hour).toISOString()));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob plan the migration", null, null, [], [bob.id]));
    await host.adapter.requested(2);

    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, bob.id));
    gate.resolve();
    await host.engine.waitForIdle();
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id));
    host.adapter.limits.clear();
    host.timer.jump(SessionResetsTests.hour + 1);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: work.id }, work.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Bob go on", bob);
    const continued = host.adapter.requests[2];

    Assert.areEqual(`${work.id},${work.id},${spare.id},${work.id}`, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.isFalse(continued?.prompt.includes("release notes") ?? true, continued?.prompt);
    Assert.isTrue(continued?.prompt.includes("plan the migration") ?? false, continued?.prompt);
    Assert.isNull(member?.nativeSessionId ?? null);
    Assert.isNull(host.adapter.requests[3]?.resumeNativeSessionId ?? null);
  }

  @TestMethod
  public async dropsTheSessionABackgroundTasksReplyGoesOnInWhenTheResetLandsWhileThatReplyWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    const bob = await SessionResetsTests.teammateAsync(host, "Bob");
    await SessionResetsTests.askAsync(host, chat.id, "@Alice start the server", alice);
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const gate = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 2 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob review it", null, null, [], [bob.id]));
    await host.adapter.requested(2);

    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true));
    Assert.isNotNull(wake);
    const divider = await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    wake.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    gate.resolve();
    await host.engine.waitForIdle();
    const woken = (await SessionResetsTests.chatAsync(host, chat.id)).at(-1);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Alice go on", alice);

    Assert.areEqual(`${divider.sequence + 1}:session-1`, `${woken?.sequence}:${woken?.provenance?.nativeSessionId}`);
    Assert.isNull(member?.nativeSessionId ?? null);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.isNull(host.adapter.requests[2]?.resumeNativeSessionId ?? null);
  }

  @TestMethod
  public async keepsATeammatesNewSessionWhenABackgroundTaskFromBeforeTheResetEndsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    await SessionResetsTests.askAsync(host, chat.id, "@Alice start the server", alice);
    const listener = host.adapter.lastListener;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);

    await SessionResetsTests.wakeAsync(host, listener);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Alice go on", alice);

    Assert.areEqual("session-1,session-2,session-1,session-2", await SessionResetsTests.sessionsAsync(host, chat.id));
    Assert.areEqual("session-2", member?.nativeSessionId);
    Assert.areEqual("null,null,session-2", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
  }

  @TestMethod
  public async resumesTheDefaultTeammatesNewSessionWhenABackgroundTaskFromBeforeTheResetEndsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    await SessionResetsTests.sendAsync(host, chat.id, "Start the server", "fake", provider);
    const listener = host.adapter.lastListener;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    await SessionResetsTests.sendAsync(host, chat.id, "Plan the migration", "fake", provider);

    await SessionResetsTests.wakeAsync(host, listener);
    await SessionResetsTests.sendAsync(host, chat.id, "Go on", "fake", provider);

    Assert.areEqual("session-1,session-2,session-1,session-2", await SessionResetsTests.sessionsAsync(host, chat.id));
    Assert.areEqual("null,null,session-2", host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(","));
  }

  @TestMethod
  public async forksNoSessionFromBeforeTheResetWhenARewindToAMessageStoppedUnsentEndsAtABackgroundTasksReply(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    const provider = (await host.providerOfAsync()).id;
    await SessionResetsTests.sendAsync(host, chat.id, "Start the server", "fake", provider);
    const listener = host.adapter.lastListener;
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, null));
    await SessionResetsTests.wakeAsync(host, listener);
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;
    const stopped = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Plan the migration", null, null),
      new RequestedSettings("fake", null, null), provider));
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(stopped.replies[0]?.id ?? ""));
    await host.engine.waitForIdle();

    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, stopped.sent.id, false));

    Assert.areEqual("session-1,session-1", await SessionResetsTests.sessionsAsync(host, chat.id));
    Assert.isFalse(rewound.sessionKept);
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, await host.answererAsync(chat.id)));
    Assert.areEqual("null,null", [member?.forkedSession, member?.nativeSessionId].map(String).join());
  }

  @TestMethod
  public async handsOverNothingFromBeforeTheResetWhenTheTeammatesNextTurnMovesOrCompacts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await SessionResetsTests.teammateAsync(host, "Alice");
    await SessionResetsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    await SessionResetsTests.askAsync(host, chat.id, "@Alice plan the migration", alice);
    const messages = await SessionResetsTests.chatAsync(host, chat.id);
    const reply = messages.at(-1);
    const sent = messages.at(-2);
    const divider = messages.find(t => t.author === MessageAuthor.TeamRun);
    Assert.isDefined(reply);
    Assert.isDefined(sent);
    Assert.isDefined(divider);
    const context = new ParticipantContext(host.messages, host.teammates, host.chats);

    const handover = await context.createHandoverAsync(reply, sent, null, [], null, null);
    const summary = await context.createSummaryPromptAsync(reply, sent, null, null);

    Assert.isFalse(handover?.text.includes("release notes") ?? false, handover?.text);
    Assert.isTrue(handover?.text.includes("plan the migration") ?? false, handover?.text);
    Assert.isNull(summary);
    Assert.isTrue(ParticipantContext.isResetOf(divider, alice.id));
    Assert.isFalse(ParticipantContext.isResetOf(divider, null));
  }

  private static async wakeAsync(host: CoreHost, listener: ITurnListener | null): Promise<void> {
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true));
    Assert.isNotNull(wake);
    wake.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null, "turn-woken"));
    await host.engine.waitForIdle();
  }

  private static async sessionsAsync(host: CoreHost, chatId: string): Promise<string> {
    return (await SessionResetsTests.chatAsync(host, chatId)).filter(t => t.author === MessageAuthor.Provider)
      .map(t => t.provenance?.nativeSessionId ?? "none").join(",");
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string, ...teammates: Teammate[]): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], teammates.map(t => t.id)));
    await host.engine.waitForIdle();
  }

  private static async sendAsync(host: CoreHost, chatId: string, text: string, kind: string, providerId: string): Promise<void> {
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings(kind, null, null), providerId));
    await host.engine.waitForIdle();
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async dispatchAsync(host: CoreHost, params: ChatSessionResetParams): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("r", MethodName.ChatSessionReset, JsonReader.toJsonValue(params.toJson())));
  }
}
