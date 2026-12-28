/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type ITurnListener, ReminderReport, Resources, SessionCarry, TaskStart, TurnReminder, TurnWake, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, type ChatMember, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatRewindParams, type ChatRewindResult,
  type ChatRewindScope, ChatSessionResetParams, Harness,
  Message, MessageAuthor, MessageIdParams, MessageListParams, MessageSendParams, OrganizationChat, OrganizationParent, Provenance,
  ProviderIdParams, RequestedSettings, type Teammate, TeammateCreateParams, TeammateFallback, TeammatePlaceParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class RewoundSessionsTests {
  private static readonly minute: number = 60_000;
  private static readonly due: number = 10 * RewoundSessionsTests.minute;

  @TestMethod
  @TestData(false, "fork-1", "null")
  @TestData(true, "session-1", "turn-1")
  public async takesEachTeammateBackToItsLastReplyThatStaysAndLeavesTheOthersInTheirSessions(whenResuming: boolean, resumed: string,
    at: string): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = whenResuming;
    host.adapter.turnTexts = [["alice one"], ["bob one"], ["alice two"], ["alice three"], ["alice four"], ["bob two"]];
    const chat = await host.createChatAsync();
    const [alice, bob] = [await RewoundSessionsTests.teammateAsync(host, "Alice"), await RewoundSessionsTests.teammateAsync(host, "Bob")];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask two");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, target);
    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, target);
    const pending = (await RewoundSessionsTests.memberAsync(host, chat, alice))?.forkedSession;
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask four");
    const used = await RewoundSessionsTests.memberAsync(host, chat, alice);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask five");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask six");

    const [, , , fourth, fifth, sixth] = host.adapter.requests;
    const fork = whenResuming ? "fork-of-session-1-at-turn-1" : "fork-1";
    Assert.areEqual("true null true", `${scope.keepsSession} ${scope.lostSessionReason} ${rewound.sessionKept}`);
    Assert.areEqual(`${resumed} ${at} session-1`, `${pending?.nativeSessionId} ${pending?.resumeAt} ${pending?.origin}`);
    Assert.areEqual(`${resumed} ${at}|${fork} null|session-2 null`, [fourth, fifth, sixth].map(t => `${t?.resumeNativeSessionId} ${t?.resumeAt}`).join("|"));
    Assert.areEqual(`${fork} null`, `${used?.nativeSessionId} ${used?.forkedSession}`);
    Assert.areEqual("false,false,true,true,false,true",
      RewoundSessionsTests.saidIn(host, 3, "ask one", "alice one", "ask two", "bob one", "ask three", "ask four"));
    Assert.areEqual("false,false,true", RewoundSessionsTests.saidIn(host, 4, "bob one", "ask four", "ask five"));
  }

  @TestMethod
  public async takesATeammateBackInItsOrganizationChat(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, alice.id, OrganizationParent.person, 0));
    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, alice.id));
    await RewoundSessionsTests.sendAsync(host, new MessageSendParams(chat.id, "ask one", null, null, [], [], alice.id));
    const target = await RewoundSessionsTests.sendAsync(host, new MessageSendParams(chat.id, "ask two", null, null, [], [], alice.id));

    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, target);
    await RewoundSessionsTests.sendAsync(host, new MessageSendParams(chat.id, "ask three", null, null, [], [], alice.id));

    Assert.isTrue(rewound.sessionKept);
    Assert.areEqual("null,session-1,fork-1", RewoundSessionsTests.resumedBy(host));
    Assert.areEqual("false,false,true", RewoundSessionsTests.saidIn(host, 2, "ask one", "ask two", "ask three"));
  }

  @TestMethod
  public async goesOnInTheSessionWhenTheRemovedReplyWasStoppedBeforeItDidAnything(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const closed = RewoundSessionsTests.closedOn(host);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const stopped = await RewoundSessionsTests.stopAsync(host, chat, alice, "ask two");

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, stopped);
    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, stopped);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    Assert.areEqual("true true", `${scope.keepsSession} ${rewound.sessionKept}`);
    Assert.areEqual("null,session-1,session-1", RewoundSessionsTests.resumedBy(host));
    Assert.areEqual("0 0", `${host.adapter.forkRequests.length} ${closed.length}`);
  }

  @TestMethod
  public async keepsTheForkForTheReplyAfterOneStoppedBeforeItDidAnythingAndTakesItBackFurther(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const second = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    const third = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    await RewoundSessionsTests.rewindAsync(host, chat, third);
    await RewoundSessionsTests.stopAsync(host, chat, alice, "ask four");
    const kept = (await RewoundSessionsTests.memberAsync(host, chat, alice))?.forkedSession;

    await RewoundSessionsTests.rewindAsync(host, chat, second);
    const further = (await RewoundSessionsTests.memberAsync(host, chat, alice))?.forkedSession;
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask five");

    Assert.areEqual("session-1 turn-2|session-1 turn-1", [kept, further].map(t => `${t?.nativeSessionId} ${t?.resumeAt}`).join("|"));
    Assert.areEqual("session-1 turn-1", `${host.adapter.requests.at(-1)?.resumeNativeSessionId} ${host.adapter.requests.at(-1)?.resumeAt}`);
  }

  @TestMethod
  public async startsANewSessionAndSaysSoBeforehandWhenTheProviderCannotGoBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const closed = RewoundSessionsTests.closedOn(host);
    const chat = await host.createChatAsync();
    const [alice, bob] = [await RewoundSessionsTests.teammateAsync(host, "Alice"), await RewoundSessionsTests.teammateAsync(host, "Bob")];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask two");
    const third = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    const fourth = await RewoundSessionsTests.askAsync(host, chat, bob, "ask four");

    const one = await RewoundSessionsTests.scopeAsync(host, chat, fourth);
    const both = await RewoundSessionsTests.scopeAsync(host, chat, third);
    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, third);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask five");

    Assert.areEqual("Bob will forget this chat. Fake provider can't go back to an earlier message, so Bob starts again and gets the chat again.",
      `${one.lostSessionTitle} ${one.lostSessionReason}`);
    Assert.areEqual("Alice and Bob will forget this chat. They can't go back to an earlier message, so they start again and get the chat again.",
      `${both.lostSessionTitle} ${both.lostSessionReason}`);
    Assert.areEqual("false false false", `${one.keepsSession} ${both.keepsSession} ${rewound.sessionKept}`);
    Assert.areEqual("null,null,session-1,session-2,null", RewoundSessionsTests.resumedBy(host));
    Assert.areEqual("true,true,false", RewoundSessionsTests.saidIn(host, 4, "ask one", "ask two", "ask three"));
    Assert.areEqual("session-1,session-2", closed.join(","));
  }

  @TestMethod
  public async saysThatASessionIsGoneAndTakesOneAsThereWhenTheLookFails(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    const looked: string[] = [];
    host.adapter.hasSessionAsync = (provider, session) => {
      looked.push(`${provider?.id === alice.providerId} ${session}`);
      return Promise.resolve(false);
    };

    const gone = await RewoundSessionsTests.scopeAsync(host, chat, target);
    host.adapter.hasSessionAsync = () => Promise.reject(new TypeError("Fixture look failed"));
    const failed = await RewoundSessionsTests.scopeAsync(host, chat, target);
    await host.providers.deleteAsync(new ProviderIdParams(alice.providerId));
    const deleted = await RewoundSessionsTests.scopeAsync(host, chat, target);

    const text = "What Alice knew can't be found any more, so Alice starts again and gets the chat again.";
    Assert.areEqual("true session-1", looked.join(","));
    Assert.areEqual(`${text}|null|${text}`, [gone, failed, deleted].map(t => String(t.lostSessionReason)).join("|"));
    Assert.isTrue(host.log.lines.includes(Resources.formatSessionNotLookedUp("fake", "TypeError")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async goesBackInNoSessionOfAnotherAccountOrOfAProviderKindThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const other = new FakeProviderAdapter("other", true);
    host.registry.register(other);
    const chat = await host.createChatAsync();
    const spare = await host.createProviderAsync("other", "Spare");
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    const reply = Listed.at((await RewoundSessionsTests.messagesAsync(host, chat)).filter(t => t.author === MessageAuthor.Provider), 0);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { providerId: spare.id }));
    const moved = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    const elsewhere = await RewoundSessionsTests.scopeAsync(host, chat, moved);
    Assert.isNotNull(reply.provenance);
    const { providerId, observed, nativeSessionId, nativeTurnId } = reply.provenance;
    await host.messages.updateAsync(reply.withProvenance(new Provenance(providerId, new RequestedSettings("gone", null, null), observed, nativeSessionId, false,
      nativeTurnId)));
    const unknown = await RewoundSessionsTests.scopeAsync(host, chat, target);

    Assert.areEqual(1, other.requests.length);
    Assert.areEqual("true,true", [elsewhere, unknown]
      .map(t => String(t.lostSessionReason?.startsWith("Alice can't go back to an earlier message, so Alice"))).join(","));
  }

  @TestMethod
  @TestData(false, "fork-1 null")
  @TestData(true, "session-1 turn-2")
  public async goesBackInTheSessionThatTheNextReplyCarriesToAnotherAccount(whenResuming: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = whenResuming;
    host.adapter.carrySession = () => Promise.resolve(SessionCarry.Carried);
    const chat = await host.createChatAsync();
    const spare = await host.createProviderAsync("fake", "Spare");
    const created = await RewoundSessionsTests.teammateAsync(host, "Alice");
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id,
      { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    host.adapter.limits.set(alice.providerId, new UsageLimit(new Date(host.timer.now() + RewoundSessionsTests.due).toISOString()));
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    host.adapter.limits.delete(alice.providerId);
    host.timer.jump(RewoundSessionsTests.due + 1);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { providerId: alice.providerId }, alice.providerId));

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, target);
    await RewoundSessionsTests.rewindAsync(host, chat, target);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    const last = host.adapter.requests.at(-1);
    Assert.areEqual([alice.providerId, spare.id, spare.id, alice.providerId].join(","), host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`true ${expected}`, `${scope.keepsSession} ${last?.resumeNativeSessionId} ${last?.resumeAt}`);
    Assert.areEqual("false,false,true", RewoundSessionsTests.saidIn(host, 3, "ask one", "ask two", "ask three"));
    Assert.areEqual("null", String((await RewoundSessionsTests.memberAsync(host, chat, alice))?.forkedSession));
  }

  @TestMethod
  public async rewindsWithoutATeammateRemovedWhileTheSessionsGoBack(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const [alice, bob] = [await RewoundSessionsTests.teammateAsync(host, "Alice"), await RewoundSessionsTests.teammateAsync(host, "Bob")];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask two");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask four");
    const fork = host.adapter.forkSession.bind(host.adapter);
    host.adapter.forkSession = async request => {
      if (request.provider?.id === alice.providerId)
        await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));
      return fork(request);
    };

    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, target);

    Assert.areEqual("4 true", `${rewound.removedMessageIds.length} ${rewound.sessionKept}`);
    Assert.areEqual("null session-2", `${await RewoundSessionsTests.memberAsync(host, chat, alice)} ${
      (await RewoundSessionsTests.memberAsync(host, chat, bob))?.forkedSession?.origin}`);
    Assert.isFalse(host.log.lines.includes(Resources.formatSessionForked(chat.id, alice.id, "session-1")), host.log.lines.join("\n"));
    Assert.isTrue(host.log.lines.includes(Resources.formatSessionForked(chat.id, bob.id, "session-2")), host.log.lines.join("\n"));
  }

  @TestMethod
  @TestData("fake", false, true, "false false null")
  @TestData("fake", true, false, "false false null")
  @TestData("fake", true, true, "true true fork-1")
  @TestData("other", true, true, "false false null")
  public async saysThatATeammateForgetsWhenItsNextReplyRunsOnAnotherProvider(kind: string, carries: boolean, sustains: boolean,
    expected: string): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const other = kind === "fake" ? host.adapter : new FakeProviderAdapter(kind, true);
    if (other !== host.adapter)
      host.registry.register(other);
    if (carries)
      host.adapter.carrySession = () => Promise.resolve(SessionCarry.Carried);
    const chat = await host.createChatAsync();
    const next = await host.createProviderAsync(kind, "Next");
    const alice = await RewoundSessionsTests.sustainAsync(host, await RewoundSessionsTests.teammateAsync(host, "Alice"), sustains);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, next.id)));

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, target);
    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, target);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    const last = other.requests.at(-1);
    Assert.areEqual(expected, `${scope.keepsSession} ${rewound.sessionKept} ${last?.resumeNativeSessionId}`);
    Assert.areEqual(next.id, last?.provider?.id);
    Assert.areEqual(scope.keepsSession === true ? "null" : "Alice now uses another provider, so Alice starts again and gets the chat again.",
      String(scope.lostSessionReason));
  }

  @TestMethod
  public async saysThatATeammateForgetsWhenOnlyAStoppedReplyOfItsNewProviderGoes(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.carrySession = () => Promise.resolve(SessionCarry.Carried);
    const chat = await host.createChatAsync();
    const next = await host.createProviderAsync("fake", "Next");
    const alice = await RewoundSessionsTests.sustainAsync(host, await RewoundSessionsTests.teammateAsync(host, "Alice"), true);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, next.id)));
    const stopped = await RewoundSessionsTests.stopAsync(host, chat, alice, "ask two");

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, stopped);
    const rewound = await RewoundSessionsTests.rewindAsync(host, chat, stopped);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    Assert.areEqual("false false", `${scope.keepsSession} ${rewound.sessionKept}`);
    Assert.areEqual("null", String(host.adapter.requests.at(-1)?.resumeNativeSessionId));
    Assert.areEqual(Resources.formatSessionElsewhere("Alice"), scope.lostSessionReason?.split(", so ")[0]);
  }

  @TestMethod
  public async takesEveryTeammateBackPastAMessageThatCannotBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const [alice, bob] = [await RewoundSessionsTests.teammateAsync(host, "Alice"), await RewoundSessionsTests.teammateAsync(host, "Bob")];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask two");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    const last = Listed.at((await RewoundSessionsTests.messagesAsync(host, chat)).slice(-1), 0);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = '{' WHERE id = ?", [last.id]));

    await RewoundSessionsTests.rewindAsync(host, chat, target);

    const members = [await RewoundSessionsTests.memberAsync(host, chat, alice), await RewoundSessionsTests.memberAsync(host, chat, bob)];
    Assert.areEqual("session-1,session-2", members.map(t => t?.forkedSession?.origin).join(","));
  }

  @TestMethod
  public async bringsTheCommandAndTheReminderOfTheLeftSessionOnceToTheNewOne(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const left: string[] = [];
    host.adapter.leaveSessionsAsync = ids => {
      left.push(...ids);
      return Promise.resolve();
    };
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "start the server");
    const old = await RewoundSessionsTests.remindAsync(host, "session-1");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    await RewoundSessionsTests.remindAsync(host, "session-1");
    await RewoundSessionsTests.rewindAsync(host, chat, target);

    const wakes = [await old.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true)), await old.onWakeAsync(new TurnWake(null, null))];
    await old.onRemindersAsync?.(new ReminderReport("session-1", 0, host.timer.now(), [RewoundSessionsTests.reminder, RewoundSessionsTests.later]));
    await host.engine.waitForIdle();
    await RewoundSessionsTests.passAsync(host, 60);
    await RewoundSessionsTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    const prompts = host.adapter.requests.slice(2).map(t => t.prompt);
    Assert.areEqual("null,null", wakes.map(t => String(t)).join(","));
    Assert.areEqual("session-1", left.join(","));
    Assert.areEqual("null,session-1,fork-1,fork-1", RewoundSessionsTests.resumedBy(host));
    Assert.areEqual("true,false|false,true", prompts.map(t => `${t.includes(Resources.leftTaskEnding)},${t.includes("Check the runs")}`).join("|"),
      prompts.join("\n---\n"));
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsAReminderOnceThatTheNewSessionReportsToo(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "set a reminder");
    await RewoundSessionsTests.remindAsync(host, "session-1");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    await RewoundSessionsTests.rewindAsync(host, chat, target);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    await RewoundSessionsTests.remindAsync(host, "fork-1");

    await RewoundSessionsTests.passAsync(host, 60);
    await RewoundSessionsTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.filter(t => t.prompt.includes("Check the runs")).length);
    Assert.areEqual("null,session-1,fork-1,fork-1", RewoundSessionsTests.resumedBy(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async saysThatTheTeammateGetsOnlyTheLatestPartOfAChatThatDoesNotFit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = [await RewoundSessionsTests.teammateAsync(host, "Alice"), await RewoundSessionsTests.teammateAsync(host, "Bob")];
    await RewoundSessionsTests.askAsync(host, chat, alice, "long ".repeat(Resources.joinPreambleMaximumCharacters / 4));
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask two");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    await RewoundSessionsTests.askAsync(host, chat, bob, "ask four");

    const { lostSessionReason } = await RewoundSessionsTests.scopeAsync(host, chat, target);

    Assert.areEqual("They can't go back to an earlier message, so they start again and get only the latest part of the chat.", lostSessionReason);
  }

  @TestMethod
  public async writesToTheLogOnceWhenASessionStartsAgainUnderItsOwnId(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    host.adapter.emptied = ["session-1"];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    host.adapter.emptied = [];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");

    const of = `The session of the teammate ${alice.id} in the chat ${chat.id}`;
    Assert.areEqual([`${of} began (session-1): ${Resources.sessionFirstReason}.`, `${of} began (session-1): ${Resources.formatSessionNotFound("session-1")}.`].join("\n"),
      host.log.lines.filter(t => t.startsWith("The session of")).join("\n"));
  }

  @TestMethod
  public async writesToTheLogWhenASessionBeginsGoesBackAndEndsAndWhyWithNothingOfTheMessages(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    const other = await host.createProviderAsync("fake", "Other");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    await RewoundSessionsTests.rewindAsync(host, chat, target);
    host.adapter.unresumable = ["fork-1"];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask three");
    host.adapter.unresumable = ["session-3"];
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask four");
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, other.id)));
    const last = await RewoundSessionsTests.askAsync(host, chat, alice, "ask five");
    host.adapter.forkFailure = new Error("ask nothing");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask six");
    await RewoundSessionsTests.rewindAsync(host, chat, last);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask seven");
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask eight");
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));

    const of = `The session of the teammate ${alice.id} in the chat ${chat.id}`;
    const lines = host.log.lines.filter(t => t.startsWith("The session of"));
    Assert.areEqual([`${of} began (session-1): ${Resources.sessionFirstReason}.`, `${of} goes back to an earlier reply (session-1): rewind.`,
      `${of} began (session-3): ${Resources.formatSessionForkBegan("fork-1")}.`, `${of} began (session-4): ${Resources.formatSessionNotFound("session-3")}.`,
      `${of} ended (session-4): ${Resources.sessionProviderChangedReason}.`, `${of} began (session-5): ${Resources.sessionFirstReason}.`,
      `${of} ended (session-5): ${Resources.sessionRewoundReason}.`,
      `${of} began (session-7): ${Resources.sessionFirstReason}.`, `${of} ended (session-7): ${Resources.sessionResetReason}.`,
      `${of} began (session-8): ${Resources.sessionFirstReason}.`,
      `${of} ended (session-8): ${Resources.sessionMemberLeftReason}.`].join("\n"), lines.join("\n"));
    Assert.isFalse(lines.join("\n").includes("ask"));
  }

  @TestMethod
  public async stopsTheCommandsOfRemovedRepliesOnly(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    const stopped: string[] = [];
    host.adapter.afterDetails = async () => {
      const id = `task-${host.adapter.requests.length}`;
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart(id, "npm run dev", () => {
        stopped.push(id);
        return Promise.resolve();
      }));
    };
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    const running = host.tasks.listRunning().length;

    await RewoundSessionsTests.rewindAsync(host, chat, target);

    Assert.areEqual("2 task-2", `${running} ${stopped.join(",")}`);
  }

  @TestMethod
  public async bringsNothingOfACommandARemovedReplyStarted(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "start the server");
    const { lastListener } = host.adapter;
    await RewoundSessionsTests.rewindAsync(host, chat, target);

    const wake = await lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true));
    await host.engine.waitForIdle();

    Assert.isNull(wake ?? null);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(2, (await RewoundSessionsTests.messagesAsync(host, chat)).length);
  }

  @TestMethod
  public async bringsNothingOfARemovedRepliesCommandWhoseEndTheEarlierReplyReports(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const { lastListener } = host.adapter;
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("item-2", "npm run dev", () => Promise.resolve()));
    };
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "start the server");
    await RewoundSessionsTests.rewindAsync(host, chat, target);

    const wake = await lastListener?.onWakeAsync(new TurnWake("item-2", "npm run dev", false, null, false, true));
    await host.engine.waitForIdle();

    Assert.isNull(wake ?? null);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(2, (await RewoundSessionsTests.messagesAsync(host, chat)).length);
  }

  @TestMethod
  public async bringsToTheNewSessionWhatACommandOfAnEarlierReplyAndWorkWithoutATaskEnded(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("item-1", "npm run dev", () => Promise.resolve()));
    };
    await RewoundSessionsTests.askAsync(host, chat, alice, "start the server");
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    const { lastListener } = host.adapter;
    await RewoundSessionsTests.rewindAsync(host, chat, target);

    await lastListener?.onWakeAsync(new TurnWake("item-1", "npm run dev", false, null, false, true));
    await host.engine.waitForIdle();
    const first = RewoundSessionsTests.saidIn(host, 2, "npm run dev", Resources.leftTaskEnding);
    await lastListener?.onWakeAsync(new TurnWake(null, null, false, "Watch the build"));
    await host.engine.waitForIdle();

    Assert.areEqual("true,true", first);
    Assert.areEqual("null,session-1,fork-1", RewoundSessionsTests.resumedBy(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async bringsToTheNewSessionWhatTheLeftOneSaysOfWorkWithoutATask(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const { lastListener } = host.adapter;
    const target = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    await RewoundSessionsTests.rewindAsync(host, chat, target);

    await lastListener?.onWakeAsync(new TurnWake(null, null, false, "Watch the build"));
    await host.engine.waitForIdle();

    Assert.areEqual("null,session-1,fork-1", RewoundSessionsTests.resumedBy(host));
    Assert.areEqual("true,true", RewoundSessionsTests.saidIn(host, 2, "Watch the build", Resources.leftTaskEnding));
    await host.engine.shutdown();
  }

  @TestMethod
  public async namesATeammateItNoLongerFindsInTheWarning(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask one");
    const last = await RewoundSessionsTests.askAsync(host, chat, alice, "ask two");
    host.adapter.hasSessionAsync = () => Promise.resolve(false);
    host.teammates.findAsync = () => Promise.resolve(null);

    const scope = await RewoundSessionsTests.scopeAsync(host, chat, last);

    Assert.areEqual(Resources.formatSessionsLost([Resources.unknownTeammate]), scope.lostSessionTitle);
  }

  @TestMethod
  public async takesTheHeirBackInTheDefaultsSessionItWentOnInAndInOneItKept(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const alice = await RewoundSessionsTests.teammateAsync(host, "Alice");
    const spare = await host.createProviderAsync("fake", "Spare");
    const member = new ChatMemberParams(chat.id, alice.id);
    const targets: string[] = [];
    for (const text of ["ask one", "ask two", "ask three", "ask four"])
      targets.push(await RewoundSessionsTests.askAsync(host, chat, alice, text));
    await RewoundSessionsTests.leaveToNobodyAsync(host, chat);

    const straight = await RewoundSessionsTests.rewindAsync(host, chat, Listed.at(targets, 3));
    const first = (await host.chats.findMemberAsync(member))?.forkedSession?.origin;
    const again = await RewoundSessionsTests.rewindAsync(host, chat, Listed.at(targets, 2));
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask five");
    await RewoundSessionsTests.leaveToNobodyAsync(host, chat);
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, spare.id)));
    const moved = await RewoundSessionsTests.askAsync(host, chat, alice, "ask six");
    const kept = (await host.chats.findMemberAsync(member))?.keptSessions.map(t => t.nativeSessionId).join();
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, null)));
    const back = await RewoundSessionsTests.rewindAsync(host, chat, moved);
    await RewoundSessionsTests.askAsync(host, chat, alice, "ask seven");

    Assert.areEqual("true session-1 true fork-2 true", `${straight.sessionKept} ${first} ${again.sessionKept} ${kept} ${back.sessionKept}`);
    Assert.areEqual("fork-2", host.adapter.requests.at(-1)?.resumeNativeSessionId);
  }

  private static async leaveToNobodyAsync(host: CoreHost, chat: Chat): Promise<void> {
    for (const reply of (await RewoundSessionsTests.messagesAsync(host, chat)).filter(t => t.author === MessageAuthor.Provider))
      await host.messages.updateAsync(Message.fromJson({ ...reply.toJson(), teammateId: null, teammateName: null }));
  }

  private static get reminder(): TurnReminder {
    return new TurnReminder("c0ffee01", "3 7 22 12 *", false, "Check the runs", true, RewoundSessionsTests.due);
  }

  private static get later(): TurnReminder {
    return new TurnReminder("1a7e0000", "0 0 1 1 *", false, "Later", true, 1_000 * RewoundSessionsTests.minute);
  }

  private static async remindAsync(host: CoreHost, sessionId: string): Promise<ITurnListener> {
    const { lastListener } = host.adapter;
    Assert.isNotNull(lastListener);
    await lastListener.onRemindersAsync?.(new ReminderReport(sessionId, 0, host.timer.now(), [RewoundSessionsTests.reminder, RewoundSessionsTests.later]));
    return lastListener;
  }

  private static async passAsync(host: CoreHost, minutes: number): Promise<void> {
    await RewoundSessionsTests.waitsAsync(host);
    host.timer.advance(minutes * RewoundSessionsTests.minute);
    await RewoundSessionsTests.waitsAsync(host);
  }

  private static async waitsAsync(host: CoreHost): Promise<void> {
    const interval = Resources.reminderCheckInterval;
    while (host.timer.pendingWithin(interval) === host.timer.pendingWithin(interval - 1))
      await host.timer.delayed;
  }

  private static closedOn(host: CoreHost): readonly string[] {
    const closed: string[] = [];
    host.adapter.closeSessions = ids => {
      closed.push(...ids);
      return Promise.resolve();
    };
    return closed;
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const provider = await host.createProviderAsync("fake", name);
    return await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
  }

  private static sustainAsync(host: CoreHost, teammate: Teammate, sustain: boolean): Promise<Teammate> {
    return host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { sustain }));
  }

  private static askAsync(host: CoreHost, chat: Chat, teammate: Teammate, text: string): Promise<string> {
    return RewoundSessionsTests.sendAsync(host, new MessageSendParams(chat.id, `@${teammate.name} ${text}`, null, null, [], [teammate.id]));
  }

  private static async sendAsync(host: CoreHost, params: MessageSendParams): Promise<string> {
    const { sent } = await host.engine.sendAsync(params);
    await host.engine.waitForIdle();
    return sent.id;
  }

  private static async stopAsync(host: CoreHost, chat: Chat, teammate: Teammate, text: string): Promise<string> {
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;
    const count = host.adapter.requests.length + 1;
    const { sent, replies } = await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} ${text}`, null, null, [], [teammate.id]));
    await host.adapter.requested(count);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(replies, 0).id));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    return sent.id;
  }

  private static scopeAsync(host: CoreHost, chat: Chat, messageId: string): Promise<ChatRewindScope> {
    return host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, messageId, false));
  }

  private static rewindAsync(host: CoreHost, chat: Chat, messageId: string): Promise<ChatRewindResult> {
    return host.engine.rewindAsync(new ChatRewindParams(chat.id, messageId, false));
  }

  private static memberAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<ChatMember | null> {
    return host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id));
  }

  private static resumedBy(host: CoreHost): string {
    return host.adapter.requests.map(t => String(t.resumeNativeSessionId)).join(",");
  }

  private static saidIn(host: CoreHost, index: number, ...texts: readonly string[]): string {
    const { prompt } = Listed.at(host.adapter.requests, index);
    return texts.map(t => String(prompt.includes(t))).join(",");
  }

  private static messagesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }
}
