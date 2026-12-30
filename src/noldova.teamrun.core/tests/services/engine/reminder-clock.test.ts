/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rmSync } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  BusyTimes, ChatEngine, type ITurnListener, ReminderReport, Resources, SessionReminder, SessionReminders, TeammateCommand, TurnOutcome, TurnReminder,
  type TurnRequest, TurnResult, TurnWake
} from "@noldova/teamrun.core";
import {
  type Chat, ChatIdParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, type ChatReminder, ChatRemindersPayload,
  ChatSessionResetParams, CommandStartParams, ErrorCode, EventName, Harness, type Message, MessageAuthor,
  MessageIdParams, MessageListParams, MessageSendParams, MessageStatus, ObservedSettings, OwnReminderCancelParams, OwnReminderListParams,
  ProviderEnabledParams, ReminderCancelParams, RequestedSettings, SharedMcpProviderSetParams, SharedMcpServerDefinition, SharedMcpTransport,
  Resources as ProtocolResources, SenderEnvironment, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { EarlierOrganizationChat } from "../../fixtures/earlier-organization-chat.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class ReminderClockTests {
  private static readonly minute: number = 60_000;
  private static readonly due: number = 10 * ReminderClockTests.minute;
  private static readonly later: TurnReminder = new TurnReminder("later", "0 7 * * *", false, "Much later", true, 600 * ReminderClockTests.minute);

  @TestMethod
  public async opensTheSessionOnceThreeMinutesBeforeAReminderAndLeavesItsTurnToTheProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const opened: TurnRequest[] = [];
    const listeners: ITurnListener[] = [];
    const isScratchUsed: boolean[] = [];
    host.adapter.openSessionAsync = (request, reminder, listener) => {
      Assert.areEqual("c0ffee01", reminder.id);
      opened.push(request);
      listeners.push(listener);
      isScratchUsed.push(host.context.scratchActivity.isUsed(chat.id));
      return Promise.resolve();
    };

    await ReminderClockTests.passAsync(host, 6);
    const early = opened.length;
    await ReminderClockTests.passAsync(host, 1);
    await ReminderClockTests.passAsync(host, 1);
    host.adapter.sessionOpenedAt = () => 7 * ReminderClockTests.minute;
    await ReminderClockTests.passAsync(host, 4);
    const { archive } = await host.chats.archiveAsync(chat.id);
    const wake = await Listed.at(listeners, 0).onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isNotNull(archive);
    Assert.isNull((await host.chats.findAsync(chat.id))?.archive);
    Assert.areEqual("0,1", [early, opened.length].join(","));
    Assert.areEqual("true,false", [...isScratchUsed, host.context.scratchActivity.isUsed(chat.id)].join(","));
    Assert.areEqual(reply.provenance?.nativeSessionId, Listed.at(opened, 0).resumeNativeSessionId);
    const messages = await ReminderClockTests.messagesAsync(host, chat);
    Assert.areEqual(JSON.stringify([3, reply.id, MessageStatus.Completed, "Started by a reminder."]),
      JSON.stringify([messages.length, messages.at(-1)?.inReplyTo, messages.at(-1)?.status, messages.at(-1)?.details[0]?.text]));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsAMissedOneTimeReminderOnceAndSaysTheTimeItWasDue(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());

    await ReminderClockTests.passAsync(host, 60);
    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    const time = Resources.formatReminderTime(ReminderClockTests.due, new Date(60 * ReminderClockTests.minute));
    const [asked, answer] = (await ReminderClockTests.messagesAsync(host, chat)).slice(2);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("session-1", Listed.at(host.adapter.requests, 1).resumeNativeSessionId);
    Assert.areEqual(JSON.stringify([MessageAuthor.User, `The reminder that you set for ${time} is due.\n\nCheck the runs`]),
      JSON.stringify([asked?.author, asked?.details[0]?.text]));
    Assert.areEqual(JSON.stringify({ kind: "reminder", name: new Date(ReminderClockTests.due).toISOString(), ending: null, text: "Check the runs" }),
      ReminderClockTests.viewOf(asked));
    Assert.areEqual(JSON.stringify([alice.id, MessageStatus.Completed, "Started by a reminder."]),
      JSON.stringify([answer?.teammateId, answer?.status, answer?.details[0]?.text]));
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async bringsAnArchivedChatBackWithoutNamingAMessageOfAnotherChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    await host.chats.archiveAsync(chat.id);

    await ReminderClockTests.passAsync(host, 60);
    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    const back = await host.chats.findAsync(chat.id);
    Assert.areEqual(4, (await ReminderClockTests.messagesAsync(host, chat)).length);
    Assert.isFalse(back?.isArchived ?? true);
    Assert.isNull(back?.returnedBy ?? null);
    await host.engine.shutdown();
  }

  @TestMethod
  public async runsMissedRemindersOneAfterTheOtherAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    await ReminderClockTests.setAsync(host, first, null, ReminderClockTests.once("b", "Second", 11), ReminderClockTests.once("a", "First", 10));
    await ReminderClockTests.setAsync(host, second, null, ReminderClockTests.once("c", "Third", 9));
    await host.engine.shutdown();
    host.timer.advance(120 * ReminderClockTests.minute);
    const before = host.adapter.requests.length;
    let running = 0;
    let most = 0;
    host.adapter.holdTurn = async () => {
      most = Math.max(most, ++running);
      await new Promise(resolve => setImmediate(resolve));
      running--;
    };
    const engine = ReminderClockTests.engineOf(host);

    await engine.reconcileAsync();
    await host.until("the three turns", () => host.adapter.requests.length === before + 3);
    await ReminderClockTests.waitsAsync(host);
    await engine.waitForIdle();

    Assert.areEqual(1, most);
    Assert.areEqual("First,Second,Third", host.adapter.requests.slice(before).map(t => t.prompt.split("\n").at(-1)).join(","));
    await engine.shutdown();
  }

  @TestMethod
  public async leavesARepeatingRemindersMissedRunToTheProviderWhoseWakeMovesItToItsNextRun(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const opened = ReminderClockTests.openedOn(host);

    await ReminderClockTests.passAsync(host, 180);
    await ReminderClockTests.passAsync(host, 1);
    const due = Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt;
    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    await ReminderClockTests.passAsync(host, 5);

    Assert.areEqual("c0ffee01", opened.join(","));
    Assert.areEqual(ReminderClockTests.due, due);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual("Started by a reminder.", (await ReminderClockTests.messagesAsync(host, chat)).at(-1)?.details[0]?.text);
    Assert.areEqual("c0ffee01,later", await ReminderClockTests.storedAsync(host));
    Assert.isTrue(Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("working")
  @TestData("plan")
  @TestData("read")
  public async resumesTheReplyStartedByAReminderInItsSession(mode: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan", "read"];
    host.adapter.readOnlyModes = ["plan", "read"];
    host.adapter.planMode = "plan";
    host.adapter.sharedServerUnavailable = () => null;
    const provider = await host.providerOfAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    host.adapter.sessionOpenedAt = () => 0;
    await ReminderClockTests.passAsync(host, 20);
    await listener.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, host.timer.now(),
      [new TurnReminder("c0ffee01", "0 * * * *", true, "Check the runs", true, 70 * ReminderClockTests.minute), ReminderClockTests.later]));
    const before = host.adapter.requests.length;
    const wake = await listener.onWakeAsync(new TurnWake(null, null));
    Assert.isNotNull(wake);
    if (mode === "plan")
      wake.onPlanReturned();
    if (mode === "read")
      wake.onWorkingMode("read");
    wake.onProgramExit(null, "SIGTERM");
    wake.end(new TurnResult(TurnOutcome.Failed, "session-1", new ObservedSettings("fake", null, null, null), "terminated"));
    await host.engine.waitForIdle();
    Assert.areEqual("Started by a reminder.", (await ReminderClockTests.messagesAsync(host, chat)).at(-1)?.details[0]?.text);
    Assert.areEqual(before + 1, host.adapter.requests.length);
    const resumed = Listed.at(host.adapter.requests, before);
    Assert.areEqual(mode === "plan", resumed.requested.planFirst);
    if (mode === "read")
      Assert.areEqual("read", resumed.requested.mode);
    Assert.areEqual(mode === "working", resumed.provider?.ownMcpServers);
    Assert.areEqual(mode === "working" ? "search" : String.empty, resumed.sharedServers.map(t => t.name).join());
    Assert.areEqual("session-1", resumed.resumeNativeSessionId);
    Assert.isTrue(resumed.requiresSession);
    await host.engine.shutdown();
  }

  @TestMethod
  public async namesTheReminderInAWakeThatStartsAfterAReportFromAfterItsTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const listener = host.adapter.lastListener;
    host.adapter.sessionOpenedAt = () => 0;
    await ReminderClockTests.passAsync(host, 20);

    await listener?.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, host.timer.now(),
      [new TurnReminder("c0ffee01", "0 * * * *", true, "Check the runs", true, 70 * ReminderClockTests.minute), ReminderClockTests.later]));
    const due = Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt;
    const wake = await listener?.onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(ReminderClockTests.due, due);
    Assert.areEqual("Started by a reminder.", (await ReminderClockTests.messagesAsync(host, chat)).at(-1)?.details[0]?.text);
    Assert.isTrue(Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsARepeatingRemindersMissedRunItselfWhenTheOpenedSessionDoesNotWithinTwoMinutes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const opened = ReminderClockTests.openedOn(host);

    await ReminderClockTests.passAsync(host, 180);
    await ReminderClockTests.passAsync(host, 1);
    const before = host.adapter.requests.length;
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();
    await ReminderClockTests.passAsync(host, 1);

    Assert.areEqual("c0ffee01", opened.join(","));
    Assert.areEqual("1,2", [before, host.adapter.requests.length].join(","));
    Assert.isTrue(Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("its folder was deleted", "Error ENOENT")
  @TestData("a launch check refuses it", "it may not start with its present settings")
  @TestData("it ends at once", "it ended before the reminder's turn")
  @TestData("it ends before the reminder's time", "it ended before the reminder's turn")
  public async startsARepeatingRemindersRunItselfAndWritesWhyToTheLogWhenItsSessionDoesNotOpen(why: string, reason: string): Promise<void> {
    let plansFirst: (() => Promise<unknown>) | null = null;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      await plansFirst?.();
      return null;
    });
    host.adapter.modeIds = ["plan", "edits"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.repeating());
    const opened = ReminderClockTests.openedOn(host);
    if (why === "its folder was deleted") {
      rmSync(join(host.directory.path, "alpha"), { recursive: true });
      host.adapter.openSessionAsync = async request => {
        await stat(request.workingDirectory);
      };
    }
    else if (why === "a launch check refuses it")
      plansFirst = () => host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    else if (why === "it ends at once")
      host.adapter.openSessionAsync = () => Promise.resolve();

    await ReminderClockTests.passAsync(host, why === "it ends before the reminder's time" ? 8 : 12);
    host.adapter.sessionOpenedAt = () => null;
    await ReminderClockTests.passAsync(host, 4);
    await host.engine.waitForIdle();

    const messages = await ReminderClockTests.messagesAsync(host, chat);
    Assert.areEqual(why === "it ends before the reminder's time" ? 1 : 0, opened.length);
    Assert.areEqual(1, messages.filter(t => t.details[0]?.text.startsWith("The reminder that you set for")).length);
    Assert.areEqual(1, host.log.lines.filter(t => t === `The session of a reminder in chat ${chat.id} wasn't opened: ${reason}`).length);
    Assert.isTrue(Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  public async opensASessionOnTimeWhileAMissedReminderOfAnotherChatStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [late, near, other] = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    await ReminderClockTests.setAsync(host, late, null, ReminderClockTests.once("missed", "Missed", 1));
    await ReminderClockTests.setAsync(host, other, null, ReminderClockTests.once("waits", "Waits", 2));
    await ReminderClockTests.setAsync(host, near, null, ReminderClockTests.once("near", "Near", 12));
    const opened = ReminderClockTests.openedOn(host);
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => finish.promise;

    await ReminderClockTests.passAsync(host, 6);
    await host.adapter.requested(4);
    await ReminderClockTests.passAsync(host, 3);
    const during = [host.adapter.requests.length, opened.join(",")];
    finish.resolve();
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([4, "near"]), JSON.stringify(during));
    Assert.areEqual("Missed,Waits", host.adapter.requests.slice(3).map(t => t.prompt.split("\n").at(-1)).join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async opensNoSessionWhenAMessageArrivesWhileItIsPreparedAndTriesAgainAfterItsReply(): Promise<void> {
    let sendsAsync: (() => Promise<unknown>) | null = null;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      const send = sendsAsync;
      sendsAsync = null;
      await send?.();
      return null;
    });
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const opened = ReminderClockTests.openedOn(host);
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => finish.promise;
    sendsAsync = async () => host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Hello"));

    await ReminderClockTests.passAsync(host, 8);
    await host.adapter.requested(2);
    const during = opened.length;
    finish.resolve();
    await host.engine.waitForIdle();
    await ReminderClockTests.passAsync(host, 1);

    Assert.areEqual("0,1", [during, opened.length].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async opensNoSessionWhileAnUpdateReplacesTheProvidersFilesAndTriesAgainOnceItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const uses: boolean[] = [];
    host.adapter.openSessionAsync = () => {
      const openedAt = host.timer.now();
      uses.push(host.registry.uses.isUsed("fake"));
      host.adapter.sessionOpenedAt = () => openedAt;
      return Promise.resolve();
    };
    const update = host.registry.uses.hold("fake");

    await ReminderClockTests.passAsync(host, 7);
    const during = uses.length;
    update[Symbol.dispose]();
    await ReminderClockTests.passAsync(host, 1);

    Assert.areEqual("0,true,false", [during, ...uses, host.registry.uses.isUsed("fake")].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("dropped while the session started", true)
  @TestData("cancelled by the teammate", false)
  @TestData("due after the session started", false)
  public async startsAReminderOnceWhoseTimePassedWhileItsSessionStarted(why: string, starts: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const session = reply.provenance?.nativeSessionId ?? "none";
    host.adapter.sessionOpenedAt = () => 9 * ReminderClockTests.minute;
    await ReminderClockTests.passAsync(host, 11);

    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(session, 9 * ReminderClockTests.minute, host.timer.now(), [ReminderClockTests.later],
      (why === "due after the session started" ? 9 : 10) * ReminderClockTests.minute, true, why === "cancelled by the teammate" ? ["c0ffee01"] : []));
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.areEqual(starts ? 2 : 1, host.adapter.requests.length);
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async removesOnlyWhatAPartialReportSaysWasCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once(), ReminderClockTests.once("two"));
    const session = reply.provenance?.nativeSessionId ?? "none";

    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport("another", 0, 1, [], 0, false, ["two"]));
    const before = await ReminderClockTests.storedAsync(host);
    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(session, 0, 1, [ReminderClockTests.once("new")], 0, false, ["two"]));

    Assert.areEqual("c0ffee01,later,two", before);
    Assert.areEqual("c0ffee01,later,new", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("replaced")
  @TestData("ended")
  public async startsARepeatingRemindersMissedRunItselfWhenItsSessionIsNoLongerTheTeammates(how: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    const reminder = new TurnReminder("c0ffee01", "0 * * * *", true, "Check the runs", true, ReminderClockTests.due);
    await ReminderClockTests.setAsync(host, chat, alice, reminder);
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, alice.id), how === "ended" ? null : "another", false, null);

    await ReminderClockTests.passAsync(host, 20);
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual("c0ffee01,later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async movesARepeatingReminderToItsNextRunWithoutATurnWhenItsSessionIsGoneAndItsProviderIsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.repeating());
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, alice.id), "another", false, null);
    const provider = (await host.providers.listAsync()).find(t => t.label === "Alice");
    Assert.isDefined(provider);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));

    await ReminderClockTests.passAsync(host, 20);
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await ReminderClockTests.messagesAsync(host, chat)).length);
    Assert.isTrue(Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  public async leavesARepeatingRemindersMissedRunWaitingWhileItsChatIsBusy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const opened = ReminderClockTests.openedOn(host);
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => finish.promise;
    await host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Work"));
    await host.adapter.requested(2);

    await ReminderClockTests.passAsync(host, 20);
    const during = [opened.length, Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt];
    finish.resolve();
    await host.engine.waitForIdle();
    await ReminderClockTests.passAsync(host, 1);

    Assert.areEqual([0, ReminderClockTests.due].join(","), during.join(","));
    Assert.areEqual("c0ffee01", opened.join(","));
    Assert.areEqual(2, host.adapter.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async startsADueReminderAndAnEndedCommandOfABusyChatInTurnsOfTheirOwn(isReminderFirst: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const states = async (): Promise<string> => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes")))
      .map(t => t.readString("state")).join(",");
    const finish = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const turn = host.adapter.requests.length;
      if (turn === 2) {
        const token = SenderEnvironment.read(request.environment);
        Assert.isNotNull(token);
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm run lint", "Lint"));
      }
      if (turn === 3)
        await finish.promise;
    };
    await host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Start it"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Work"));
    await host.adapter.requested(3);

    if (isReminderFirst)
      await ReminderClockTests.passAsync(host, 20);
    Listed.at(host.commands.started, 0).end(0);
    if (!isReminderFirst) {
      await host.until("the ended command", async () => await states() === "Ready");
      await ReminderClockTests.passAsync(host, 20);
    }
    await host.until("both notices", async () => await states() === "Ready,Ready");
    finish.resolve();
    await host.until("both turns", async () => await states() === "Delivered,Delivered");
    await host.engine.waitForIdle();

    const messages = (await ReminderClockTests.messagesAsync(host, chat)).slice(6);
    const textsOf = (author: MessageAuthor): readonly string[] => messages.filter(t => t.author === author).map(t => t.details[0]?.text ?? String.empty);
    const asked = textsOf(MessageAuthor.User);
    const reminders = asked.map(t => t.includes("The reminder that you set for "));
    Assert.areEqual(5, host.adapter.requests.length);
    Assert.areEqual("false,true", reminders.toSorted().join(","));
    Assert.areEqual(reminders.map(t => !t).join(","), asked.map(t => t.includes('background command "Lint"')).join(","));
    Assert.areEqual(reminders.join(","), textsOf(MessageAuthor.Provider).map(t => t === "Started by a reminder.").join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async givesAReminderAnotherSetInAnOrganizationChatOfAnEarlierVersionToItsTeammateWithoutOpeningTheOldSession(byDefault: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    const bob = await ReminderClockTests.teammateAsync(host, "Bob");
    await ReminderClockTests.setAsync(host, chat, byDefault ? null : bob, ReminderClockTests.once());
    await EarlierOrganizationChat.takeAsync(host, chat, alice, bob);
    const opened = ReminderClockTests.openedOn(host);

    await ReminderClockTests.passAsync(host, 8);
    await ReminderClockTests.passAsync(host, 12);
    await host.engine.waitForIdle();
    const answer = (await ReminderClockTests.messagesAsync(host, chat)).at(-1);

    Assert.areEqual(String.empty, opened.join(","));
    Assert.areEqual(JSON.stringify([2, alice.id, "Started by a reminder."]),
      JSON.stringify([host.adapter.requests.length, answer?.teammateId, answer?.details[0]?.text]));
    await host.engine.shutdown();
  }

  @TestMethod
  public async opensATeammatesSessionAsItsTurnsDoAndEndsTheOpeningWhenTeamRunStops(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined,
      () => Promise.resolve(new TeammateCommand("acme teamrun", { PATH: "/command" })), new FakeTurnToolSessions());
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    const opened = Promise.withResolvers<TurnRequest>();
    const signals: AbortSignal[] = [];
    host.adapter.openSessionAsync = async (request, _reminder, _listener, signal) => {
      signals.push(signal);
      opened.resolve(request);
      await new Promise(resolve => signal.addEventListener("abort", resolve, { once: true }));
    };

    await ReminderClockTests.waitsAsync(host);
    host.timer.advance(8 * ReminderClockTests.minute);
    const request = await opened.promise;
    const before = signals.map(t => t.aborted);
    await host.engine.shutdown();

    const turn = Listed.at(host.adapter.requests, 0);
    Assert.areEqual("false,true", [...before, ...signals.map(t => t.aborted)].join(","));
    Assert.areEqual("session-1", request.resumeNativeSessionId);
    Assert.isNotNull(request.instructions);
    Assert.areEqual(JSON.stringify([turn.instructions, turn.instructionsWithoutTools, turn.scratchDirectory, turn.workingDirectory]),
      JSON.stringify([request.instructions, request.instructionsWithoutTools, request.scratchDirectory, request.workingDirectory]));
  }

  @TestMethod
  public async opensTheSessionOfAReminderSetBeforeARestartByAReplyThatNamesNoProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    await host.engine.shutdown();
    await host.context.database.connection.executeAsync(new SqlQuery(
      "UPDATE messages SET json = json_set(json, '$.provenance.providerId', NULL) WHERE id = ?", [reply.id]));
    const opened: TurnRequest[] = [];
    const listeners: ITurnListener[] = [];
    host.adapter.openSessionAsync = (request, _reminder, listener) => {
      opened.push(request);
      listeners.push(listener);
      return Promise.resolve();
    };
    const engine = ReminderClockTests.engineOf(host);

    await engine.reconcileAsync();
    await ReminderClockTests.passAsync(host, 8);
    const wake = await Listed.at(listeners, 0).onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await engine.waitForIdle();

    Assert.areEqual(JSON.stringify([null]), JSON.stringify(opened.map(t => t.provider)));
    Assert.areEqual(reply.id, (await ReminderClockTests.messagesAsync(host, chat)).at(-1)?.inReplyTo);
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await engine.shutdown();
  }

  @TestMethod
  @TestData("the adapter opens none")
  @TestData("the chat's project is gone")
  @TestData("Plan first was turned on meanwhile")
  public async opensNoSessionWhen(why: string): Promise<void> {
    let plansFirst: (() => Promise<unknown>) | null = null;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, async () => {
      await plansFirst?.();
      return null;
    });
    host.adapter.modeIds = ["plan", "edits"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    const opened: string[] = [];
    if (why !== "the adapter opens none")
      host.adapter.openSessionAsync = (_request, reminder) => {
        opened.push(reminder.id);
        return Promise.resolve();
      };
    if (why === "the chat's project is gone")
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET json = json_set(json, '$.projectId', 'gone') WHERE id = ?",
        [chat.id]));
    else if (why === "Plan first was turned on meanwhile")
      plansFirst = () => host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));

    await ReminderClockTests.passAsync(host, 8);

    Assert.areEqual(String.empty, opened.join(","));
    Assert.areEqual("c0ffee01,later", await ReminderClockTests.storedAsync(host));
    Assert.areEqual(why === "the adapter opens none" ? 0 : 1, host.log.lines.filter(t => t.startsWith("The session of a reminder")).length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsTheEarliestDueReminderFirstAndForgetsOneTheSessionNoLongerReports(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once("b", "Second", 11), ReminderClockTests.once("a", "First", 10));
    const listener = host.adapter.lastListener;
    host.adapter.sessionOpenedAt = () => 0;

    await ReminderClockTests.passAsync(host, 11);
    const wake = await listener?.onWakeAsync(new TurnWake(null, null));
    const left = await ReminderClockTests.storedAsync(host);
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    await listener?.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, host.timer.now(), [ReminderClockTests.later]));

    Assert.areEqual("b,later", left);
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async keepsAReminderWhoseTurnIsSavedAsAgentsAreStoppedAndStartsItOnceAfterResuming(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const listener = host.adapter.lastListener;
    host.adapter.sessionOpenedAt = () => 0;
    await ReminderClockTests.passAsync(host, 10);
    const stops: Promise<void>[] = [];
    let wake: unknown;

    {
      using _ = new StatementTrap(host.context.database.connection, t => {
        if (t.text.startsWith("INSERT INTO messages") && stops.length === 0)
          stops.push(host.engine.stopAgentsAsync());
        return t;
      });
      wake = await listener?.onWakeAsync(new TurnWake(null, null));
    }
    await Promise.all(stops);
    const missed = (await ReminderClockTests.remindersAsync(host)).map(t => t.isMissed);
    const during = host.adapter.requests.length;
    await host.engine.resumeAgentsAsync();
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("true,false", missed.join(","));
    Assert.areEqual("1,2", [during, host.adapter.requests.length].join(","));
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async leavesOutAReminderThatCannotBeReadAndWritesItToTheLogOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE sessionReminders SET json = '{}' WHERE json ->> '$.reminderId' = 'later'"));

    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(1, host.log.lines.filter(t => t.includes("wasn't read and is left out")).length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async showsAReminderWithoutATurnWhenThePersonStoppedTheTeammatesReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once(), ReminderClockTests.repeating("daily"));
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Go on"));
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    await host.engine.waitForIdle();
    const opened: string[] = [];
    host.adapter.openSessionAsync = (_request, reminder) => {
      opened.push(reminder.id);
      return Promise.resolve();
    };

    await ReminderClockTests.passAsync(host, 8);
    await ReminderClockTests.passAsync(host, 172);
    await host.engine.waitForIdle();

    const time = Resources.formatReminderTime(ReminderClockTests.due, new Date(180 * ReminderClockTests.minute));
    const shown = (await ReminderClockTests.messagesAsync(host, chat)).at(-1);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(String.empty, opened.join(","));
    Assert.areEqual(`The reminder set for ${time} didn't start a reply, because its last reply was stopped.\n\nCheck the runs`, shown?.details[0]?.text);
    Assert.areEqual(JSON.stringify({ kind: "reminder", name: new Date(ReminderClockTests.due).toISOString(),
      ending: "its last reply was stopped", text: "Check the runs" }),
      ReminderClockTests.viewOf(shown));
    Assert.areEqual(ProtocolResources.wakeNotStartedEnd, JsonReader.fromValue(shown?.details[0]?.payload).readString(ProtocolResources.wakeEndField));
    Assert.areEqual("daily,later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsRemindersAgainAfterTheTeammateReportsThemInANewTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    host.adapter.holdUntilAbort = true;
    await host.engine.sendAsync(await ReminderClockTests.paramsAsync(host, chat, "Go on"));
    await host.adapter.requested(2);
    await host.engine.cancelChatAsync(new ChatIdParams(chat.id));
    await host.engine.waitForIdle();
    const held = (await ReminderClockTests.remindersAsync(host)).map(t => t.isHeld);
    host.adapter.holdUntilAbort = false;
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());

    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    Assert.areEqual("true,true", held.join(","));
    Assert.areEqual(4, host.adapter.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async showsAReminderWithoutATurnWhileItsProviderIsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    await host.providers.setEnabledAsync(new ProviderEnabledParams((await host.providerOfAsync()).id, false));

    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    const shown = (await ReminderClockTests.messagesAsync(host, chat)).at(-1);
    Assert.areEqual("its provider is turned off", JsonReader.fromValue(JSON.parse(ReminderClockTests.viewOf(shown))).readString("ending"));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("one-time", true)
  @TestData("one-time", false)
  @TestData("repeating", true)
  @TestData("repeating", false)
  public async startsAReminderOnTheTeammatesNextAccountWhileItsOwnIsOffAndOpensNoSessionThere(kind: string, sustains: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    const spare = await host.createProviderAsync("fake", "Spare");
    await ReminderClockTests.setAsync(host, chat, alice, kind === "repeating" ? ReminderClockTests.repeating() : ReminderClockTests.once());
    const opened = ReminderClockTests.openedOn(host);
    if (sustains)
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    else
      await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, spare.id)));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(alice.providerId, false));

    await ReminderClockTests.passAsync(host, 9);
    await ReminderClockTests.passAsync(host, 11);
    await host.engine.waitForIdle();

    Assert.areEqual("Alice,Spare", host.adapter.requests.map(t => String(t.provider?.label)).join(","));
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("Check the runs") === true);
    Assert.areEqual(0, opened.length);
    Assert.areEqual(kind === "repeating" ? "c0ffee01,later" : "later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("one-time")
  @TestData("repeating")
  @TestData("one-time and repeating")
  public async holdsTheRemindersOfAnOpenSessionOnAFallbackWhenNoAccountCanReply(kinds: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    const spare = await host.createProviderAsync("fake", "Spare");
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null)] }));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(alice.providerId, false));
    const isShown = kinds.includes("one-time");
    const isKept = kinds.includes("repeating");
    const reminders = [...isShown ? [ReminderClockTests.once("c0ffee02")] : [], ...isKept ? [ReminderClockTests.repeating()] : []];
    await ReminderClockTests.setAsync(host, chat, alice, ...reminders);
    const listener = host.adapter.lastListener;
    host.adapter.sessionOpenedAt = () => 0;
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));
    await ReminderClockTests.passAsync(host, 10);

    const wake = await listener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    const missed = (await ReminderClockTests.remindersAsync(host)).filter(t => t.isMissed).length;
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    const shown = (await ReminderClockTests.messagesAsync(host, chat)).slice(2);
    Assert.isNull(wake);
    Assert.areEqual("Spare", host.adapter.requests.map(t => String(t.provider?.label)).join(","));
    Assert.areEqual(kinds.split(" and ").length, missed);
    Assert.areEqual(isShown ? "its provider is turned off" : "",
      shown.map(t => JsonReader.fromValue(JSON.parse(ReminderClockTests.viewOf(t))).readString("ending")).join(","));
    Assert.areEqual(isKept ? "c0ffee01,later" : "later", await ReminderClockTests.storedAsync(host));
    Assert.isTrue((await ReminderClockTests.remindersAsync(host)).every(t => !t.isMissed && t.dueAt > host.timer.now()));
    await host.engine.shutdown();
  }

  @TestMethod
  public async waitsWhileAgentsAreStoppedAndStartsTheMissedReminderAfterResuming(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    await host.engine.stopAgentsAsync();

    await ReminderClockTests.passAsync(host, 60);
    const during = host.adapter.requests.length;
    await host.engine.resumeAgentsAsync();
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.areEqual("1,2", [during, host.adapter.requests.length].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("stopped agents", true)
  @TestData("a stopped reply", false)
  @TestData("a provider that is off", false)
  public async keepsAReminderThatFiresInAnOpenSessionButMayStartNoTurn(why: string, startsLater: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const listener = host.adapter.lastListener;
    host.adapter.sessionOpenedAt = () => 0;
    await ReminderClockTests.passAsync(host, 9);
    if (why === "stopped agents")
      await host.engine.stopAgentsAsync();
    else if (why === "a stopped reply")
      await host.context.database.connection.executeAsync(new SqlQuery(
        "UPDATE sessionReminders SET json = json_set(json, '$.held', json('true')) WHERE json ->> '$.reminderId' = 'c0ffee01'"));
    else
      await host.providers.setEnabledAsync(new ProviderEnabledParams((await host.providerOfAsync()).id, false));

    const wake = await listener?.onWakeAsync(new TurnWake(null, null)) ?? null;
    const missed = (await ReminderClockTests.remindersAsync(host)).map(t => t.isMissed);
    await host.engine.resumeAgentsAsync();
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("true,false", missed.join(","));
    Assert.areEqual(startsLater ? 2 : 1, host.adapter.requests.length);
    Assert.isTrue((await ReminderClockTests.messagesAsync(host, chat)).filter(t => t.sequence > reply.sequence).length > 0);
    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsAReminderTheProviderCannotRestoreOnceItsSessionClosed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, new TurnReminder("wakeup", "3 7 22 12 *", false, "Look again", false, ReminderClockTests.due));
    let openedAt: number | null = 0;
    host.adapter.sessionOpenedAt = () => openedAt;

    await ReminderClockTests.passAsync(host, 12);
    const open = host.adapter.requests.length;
    openedAt = null;
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.areEqual("1,2", [open, host.adapter.requests.length].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async writesASessionThatDoesNotOpenToTheLogAndStartsItsReminderAfterItsTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    host.adapter.openSessionAsync = () => Promise.reject(new TypeError("Fixture did not open"));

    await ReminderClockTests.passAsync(host, 8);
    const before = host.adapter.requests.length;
    await ReminderClockTests.passAsync(host, 3);
    await host.engine.waitForIdle();

    Assert.areEqual("1,2", [before, host.adapter.requests.length].join(","));
    Assert.areEqual(1, host.log.lines.filter(t => t.startsWith(`The session of a reminder in chat ${chat.id} wasn't opened`)).length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsAReminderWhoseFirstRunComesAfterItsLifetimeOnceAndThenDropsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, new TurnReminder("c0ffee01", "0 * * * *", true, "Check the runs", true, ReminderClockTests.due,
      ReminderClockTests.due - 1));
    const opened = ReminderClockTests.openedOn(host);

    await ReminderClockTests.passAsync(host, 8);
    const before = host.adapter.requests.length;
    await ReminderClockTests.passAsync(host, 3);
    await host.engine.waitForIdle();
    const left = await ReminderClockTests.storedAsync(host);
    await ReminderClockTests.passAsync(host, 120);
    await host.engine.waitForIdle();

    Assert.areEqual("1,2", [before, host.adapter.requests.length].join(","));
    Assert.areEqual(0, opened.length);
    Assert.areEqual("later", left);
    await host.engine.shutdown();
  }

  @TestMethod
  public async dropsAReminderThatLostTheMessagesItStartsFrom(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once("lost"));
    await host.context.database.connection.executeAsync(new SqlQuery(
      "UPDATE sessionReminders SET json = json_set(json, '$.sourceMessageId', 'gone', '$.setByMessageId', 'gone') WHERE json ->> '$.reminderId' = 'lost'"));

    await ReminderClockTests.passAsync(host, 60);

    Assert.areEqual("later", await ReminderClockTests.storedAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async goesOnCheckingAfterAFailure(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [broken, whole] = [await host.createChatAsync(), await host.createChatAsync()];
    await ReminderClockTests.setAsync(host, broken, null, ReminderClockTests.once());
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE sessionReminders SET json = json_set(json, '$.kind', 'unknown')"));
    await ReminderClockTests.setAsync(host, whole, null, ReminderClockTests.once());

    await ReminderClockTests.passAsync(host, 60);
    await host.engine.waitForIdle();
    const started = host.adapter.requests.length;
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE sessionReminders RENAME TO heldReminders"));
    await ReminderClockTests.passAsync(host, 1);
    await host.context.database.connection.executeAsync(new SqlQuery("ALTER TABLE heldReminders RENAME TO sessionReminders"));

    Assert.areEqual(3, started);
    Assert.isTrue(host.log.lines.filter(t => t.startsWith("The waiting reminders weren't checked")).length > 1);
    await host.engine.shutdown();
  }

  @TestMethod
  public async showsAReminderThatWasRefusedRightBeforeTeamRunStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null);
    const wake = { id: "w-1", kind: "Reminder", chatId: chat.id, sourceMessageId: reply.id, watchedChatId: chat.id, watchedIds: ["r-1"], state: "Waiting",
      text: "The reminder didn't start a reply.", hop: 0, createdAt: "t", turns: 1,
      view: { kind: "reminder", name: "2026-12-22T07:03:00.000Z", ending: "its provider is turned off", text: "Check" } };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      [wake.id, chat.id, wake.state, JSON.stringify(wake)]));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    const shown = (await ReminderClockTests.messagesAsync(host, chat)).at(-1);
    Assert.areEqual(wake.text, shown?.details[0]?.text);
    Assert.areEqual(JSON.stringify(wake.view), ReminderClockTests.viewOf(shown));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("chat")
  @TestData("teammate")
  @TestData("session")
  public async forgetsRemindersWithTheirChatTheirTeammateAndTheirSession(what: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once("own"));

    if (what === "chat")
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
    else if (what === "teammate")
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, alice.id));
    else
      await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));

    Assert.areEqual(what === "chat" ? String.empty : "later,own", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async keepsNoReminderOfTheOldSessionAndGoesOnInTheNewOneWhenTheOldOneReportsAndStartsAReminderAfterAReset(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    const old = host.adapter.lastListener;
    Assert.isNotNull(old);
    await host.engine.resetSessionAsync(new ChatSessionResetParams(chat.id, alice.id));
    const fresh = await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once("fresh"));

    await old.onRemindersAsync?.(new ReminderReport("session-1", 0, host.timer.now(), [ReminderClockTests.once("left")]));
    const kept = await ReminderClockTests.storedAsync(host);
    host.timer.advance(ReminderClockTests.due);
    const wake = await old.onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(TurnOutcome.Completed, "session-1", new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.areEqual("fresh,later", kept);
    Assert.areEqual("fresh,later", await ReminderClockTests.storedAsync(host));
    Assert.isNotNull(wake);
    Assert.areEqual(fresh.provenance?.nativeSessionId, member?.nativeSessionId);
    Assert.areNotEqual("session-1", member?.nativeSessionId);
    await host.engine.shutdown();
  }

  @TestMethod
  public async listsTheRemindersThatWaitWithTheNextOneFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once("early", "First", 5));

    const helper = (await host.chats.findAsync(chat.id))?.responder?.teammateId ?? null;
    const listed = (await host.engine.listRemindersAsync(new ChatIdParams(chat.id))).reminders;
    const told = ChatRemindersPayload.fromJson(Listed.at(host.listener.events.filter(t => t.name === EventName.RemindersChanged), -1).payload);

    Assert.isNotNull(helper);
    Assert.areEqual(JSON.stringify([[alice.id, "First", new Date(5 * ReminderClockTests.minute).toISOString()], [helper, "Check the runs",
      new Date(ReminderClockTests.due).toISOString()]]), JSON.stringify(listed.slice(0, 2).map(t => [t.teammateId, t.text, t.dueAt])));
    Assert.areEqual(JSON.stringify(listed), JSON.stringify(told.reminders));
    await host.engine.shutdown();
  }

  @TestMethod
  public async neverStartsACancelledReminderAlsoAfterARestartAndWhenItsSessionReportsItAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const opened = ReminderClockTests.openedOn(host);
    const listener = host.adapter.lastListener;

    const left = await ReminderClockTests.cancelAsync(host, chat, "Check the runs");
    await listener?.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, 1,
      [ReminderClockTests.once(), ReminderClockTests.later]));
    const kept = await ReminderClockTests.storedAsync(host);
    await host.engine.shutdown();
    host.timer.advance(60 * ReminderClockTests.minute);
    const engine = ReminderClockTests.engineOf(host);
    await engine.reconcileAsync();
    await ReminderClockTests.waitsAsync(host);
    await engine.waitForIdle();
    await listener?.onRemindersAsync?.(new ReminderReport("session-2", 0, host.timer.now(), [ReminderClockTests.later]));

    Assert.areEqual("Much later", left.map(t => t.text).join(","));
    Assert.areEqual("c0ffee01,later", kept);
    Assert.areEqual(0, opened.length);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await ReminderClockTests.messagesAsync(host, chat)).length);
    Assert.isFalse((await ReminderClockTests.storedAsync(host)).includes("c0ffee01"));
    await engine.shutdown();
  }

  @TestMethod
  public async neverStartsAReminderCancelledBetweenItsCheckAndItsStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const cancelled = Listed.at(await ReminderClockTests.remindersAsync(host), 0).cancelled();
    const cancels: Promise<void>[] = [];

    {
      using _ = new StatementTrap(host.context.database.connection, (t, transaction) => {
        if (t.text === Resources.selectChatReminders && !Object.isNull(transaction) && cancels.length === 0)
          cancels.push(new SessionReminders(host.context, host.messages, null, () => undefined, new BusyTimes(host.timer)).updateAsync(cancelled, transaction));
        return t;
      });
      await ReminderClockTests.passAsync(host, 60);
      await ReminderClockTests.passAsync(host, 1);
    }
    await Promise.all(cancels);
    await host.engine.waitForIdle();

    Assert.areEqual(1, cancels.length);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await ReminderClockTests.messagesAsync(host, chat)).length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async refusesACancelledRemindersRunsAndNoOtherWithTheSameWords(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating(), ReminderClockTests.once("same", "Check the runs", 30));
    const listener = host.adapter.lastListener;
    const askAsync = async (prompt: string): Promise<boolean | undefined> => await listener?.refusesReminderAsync?.([prompt]);

    const before = await askAsync("Check the runs");
    await ReminderClockTests.cancelAsync(host, chat, "Check the runs");
    host.timer.advance(ReminderClockTests.due);
    const refused = await askAsync("Check the runs");
    const other = await askAsync("Something else");
    const next = Listed.at(await ReminderClockTests.remindersAsync(host), 0);
    const second = await askAsync("Check the runs");

    Assert.areEqual("false,true,false,false", [before, refused, other, second].join(","));
    Assert.isTrue(next.isCancelled && next.dueAt > host.timer.now());
    await host.engine.shutdown();
  }

  @TestMethod
  public async refusesACancelledReminderByAnyOfTheTextsItMayBeKeptWithAndLetsTheOneDueFirstDecide(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once("first", "<<first>>", 10), ReminderClockTests.once("second", "<<second>>", 20));
    const listener = host.adapter.lastListener;
    await ReminderClockTests.cancelAsync(host, chat, "<<second>>");
    const askAsync = async (): Promise<boolean | undefined> => await listener?.refusesReminderAsync?.(["A long text", "<<first>>", "<<second>>"]);

    host.timer.advance(10 * ReminderClockTests.minute);
    const whileFirstIsDue = await askAsync();
    await ReminderClockTests.cancelAsync(host, chat, "<<first>>");
    const onceFirstIsCancelled = await askAsync();

    Assert.areEqual("false,true", [whileFirstIsDue, onceFirstIsCancelled].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async letsALaterReminderRunWhenACancelledOneWithTheSameWordsCameDueWhileTheSessionWasClosed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once(), ReminderClockTests.once("same", "Check the runs", 30));
    const listener = host.adapter.lastListener;
    await ReminderClockTests.cancelAsync(host, chat, "Check the runs");
    host.adapter.sessionOpenedAt = () => 28 * ReminderClockTests.minute;

    host.timer.advance(30 * ReminderClockTests.minute);
    const later = await listener?.refusesReminderAsync?.(["Check the runs"]);
    host.adapter.sessionOpenedAt = () => 0;
    const earlier = await listener?.refusesReminderAsync?.(["Check the runs"]);

    Assert.areEqual("false,true", [later, earlier].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async removesACancelledReminderOnceItsRunWasRefusedAndTheSessionNoLongerReportsItAndAMissedOneAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reply = await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.once());
    const listener = host.adapter.lastListener;
    await ReminderClockTests.cancelAsync(host, chat, "Check the runs");
    host.timer.advance(ReminderClockTests.due);

    const refused = [await listener?.refusesReminderAsync?.(["Check the runs"]), await listener?.refusesReminderAsync?.(["Check the runs"])];
    const kept = await ReminderClockTests.storedAsync(host);
    await listener?.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, host.timer.now(), [ReminderClockTests.later]));
    const missed = Listed.at(await ReminderClockTests.remindersAsync(host), 0).missed();
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE sessionReminders SET json = ? WHERE id = ?",
      [JSON.stringify(missed.toJson()), missed.id]));
    const left = await ReminderClockTests.cancelAsync(host, chat, "Much later");
    const again = await host.engine.cancelReminderAsync(new ReminderCancelParams(chat.id, missed.id));

    Assert.areEqual("true,false", refused.join(","));
    Assert.areEqual("c0ffee01,later", kept);
    Assert.areEqual("0,0,", [left.length, again.reminders.length, await ReminderClockTests.storedAsync(host)].join(","));
    await host.engine.shutdown();
  }

  @TestMethod
  public async letsATeammateListAndCancelItsRemindersOfAnEarlierSessionAndNoOthers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    const bob = await ReminderClockTests.teammateAsync(host, "Bob");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.once());
    await ReminderClockTests.setAsync(host, chat, bob, ReminderClockTests.once("bobs", "Look at the build"));
    const other = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, other, alice, ReminderClockTests.once("elsewhere", "In another chat", 500));
    const elsewhere = Listed.at((await host.engine.listRemindersAsync(new ChatIdParams(other.id))).reminders, 0);
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, alice.id), "another", false, null);
    const ofBob = Listed.at((await host.engine.listRemindersAsync(new ChatIdParams(chat.id))).reminders.filter(t => t.teammateId === bob.id), 0);
    const tokens: string[] = [];
    const seen: string[] = [];
    const codes: string[] = [];
    const cancelOwnAsync = async (id: string): Promise<void> => {
      const cancel = new OwnReminderCancelParams(Listed.at(tokens, 0), id);
      codes.push((await Assert.throwsAsync(() => host.engine.cancelOwnReminderAsync(cancel), ServiceException)).info.name);
    };
    host.adapter.holdTurn = async request => {
      tokens.push(SenderEnvironment.read(request.environment) ?? "none");
      const { reminders } = await host.engine.listOwnRemindersAsync(new OwnReminderListParams(Listed.at(tokens, 0)));
      const own = Listed.at(reminders, 0);
      const left = await host.engine.cancelOwnReminderAsync(new OwnReminderCancelParams(Listed.at(tokens, 0), own.id));
      seen.push(...[reminders, left.reminders].map(t => t.map(u => u.text).join(",")));
      await cancelOwnAsync(own.id);
      await cancelOwnAsync(ofBob.id);
      await cancelOwnAsync(elsewhere.id);
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice cancel it", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.holdTurn = null;
    await cancelOwnAsync(ofBob.id);
    const told = ChatRemindersPayload.fromJson(Listed.at(host.listener.events.filter(t => t.name === EventName.RemindersChanged), -1).payload);
    await host.engine.shutdown();
    host.timer.advance(60 * ReminderClockTests.minute);
    const engine = ReminderClockTests.engineOf(host);

    await engine.reconcileAsync();
    await ReminderClockTests.waitsAsync(host);
    await engine.waitForIdle();

    Assert.areEqual("Check the runs,Much later|Much later", seen.join("|"));
    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.Unauthorized].join(","), codes.join(","));
    Assert.areEqual("In another chat,Much later", (await engine.listRemindersAsync(new ChatIdParams(other.id))).reminders.map(t => t.text).join(","));
    Assert.areEqual("Look at the build,Much later,Much later", told.reminders.map(t => t.text).join(","));
    Assert.areEqual("true,false", ["Look at the build", "Check the runs"].map(t => host.adapter.requests.slice(4).some(u => u.prompt.includes(t))).join(","));
    Assert.areEqual(5, host.adapter.requests.length);
    await engine.shutdown();
  }

  @TestMethod
  @TestData("completed", TurnOutcome.Completed, 4)
  @TestData("failed", TurnOutcome.Failed, 3)
  public async startsAHeldReminderAgainAfterALaterReplyInANewSession(how: string, outcome: TurnOutcome, requests: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.repeating());
    await ReminderClockTests.stopAsync(host, chat, alice);
    const held = (await ReminderClockTests.remindersAsync(host)).map(t => t.isHeld);
    host.adapter.outcome = outcome;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    host.adapter.outcome = TurnOutcome.Completed;

    await ReminderClockTests.passAsync(host, 20);
    await host.engine.waitForIdle();

    Assert.areEqual("true,true", held.join(","));
    Assert.areEqual(requests, host.adapter.requests.length, how);
    Assert.areEqual(outcome === TurnOutcome.Completed, host.adapter.requests.at(-1)?.prompt.includes("Check the runs"), how);
    Assert.areEqual("c0ffee01,later", await ReminderClockTests.storedAsync(host));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("completed", TurnOutcome.Completed)
  @TestData("failed", TurnOutcome.Failed)
  @TestData("stopped", TurnOutcome.Interrupted)
  public async releasesHeldRemindersOnceATurnTheProviderStartsItselfCompletes(how: string, outcome: TurnOutcome): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, ReminderClockTests.repeating());
    await ReminderClockTests.stopAsync(host, chat, alice);
    host.adapter.outcome = TurnOutcome.Failed;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go on", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const held = (await ReminderClockTests.remindersAsync(host)).map(t => t.isHeld);

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake(null, null));
    wake?.end(new TurnResult(outcome, "session-9", new ObservedSettings("fake", null, null, null), outcome === TurnOutcome.Failed ? "No answer." : null));
    await host.engine.waitForIdle();

    const isCompleted = outcome === TurnOutcome.Completed;
    Assert.isFalse(Object.isNullOrUndefined(wake));
    Assert.areEqual("true,true", held.join(","));
    Assert.areEqual([!isCompleted, !isCompleted].join(","), (await ReminderClockTests.remindersAsync(host)).map(t => t.isHeld).join(","), how);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("one-time")
  @TestData("repeating")
  public async startsAHeldReminderThatIsReleasedWhileTheClockLooksAtIt(kind: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await ReminderClockTests.teammateAsync(host, "Alice");
    await ReminderClockTests.setAsync(host, chat, alice, kind === "repeating" ? ReminderClockTests.repeating() : ReminderClockTests.once());
    await ReminderClockTests.stopAsync(host, chat, alice);
    const reminders = new SessionReminders(host.context, host.messages, null, () => undefined, new BusyTimes(host.timer));
    const findMemberAsync = host.chats.findMemberAsync.bind(host.chats);
    let released = 0;
    host.timer.advance(20 * ReminderClockTests.minute);
    host.chats.findMemberAsync = async (params, transaction) => {
      if (released++ === 0)
        await reminders.releaseAsync(chat.id, alice.id);
      return findMemberAsync(params, transaction);
    };

    await ReminderClockTests.passAsync(host, 1);
    await ReminderClockTests.passAsync(host, 1);
    await host.engine.waitForIdle();

    Assert.isTrue(released > 0);
    Assert.areEqual(3, host.adapter.requests.length, kind);
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("Check the runs") === true);
    await host.engine.shutdown();
  }

  @TestMethod
  public async leavesAReminderThatIsDueAtAnotherTimeByNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await ReminderClockTests.setAsync(host, chat, null, ReminderClockTests.repeating());
    const reminders = new SessionReminders(host.context, host.messages, null, () => undefined, new BusyTimes(host.timer));
    const read = Listed.at(await ReminderClockTests.remindersAsync(host), 0);
    const moveAsync = (): Promise<void> => host.context.database.connection.runInTransactionAsync(t => reminders.moveOnAsync(read, read.dueAt, t));
    await moveAsync();
    const moved = Listed.at(await ReminderClockTests.remindersAsync(host), 0);

    await moveAsync();
    await reminders.passOverAsync(read, read.dueAt);

    Assert.isTrue(moved.dueAt > read.dueAt);
    Assert.areEqual(moved.dueAt, Listed.at(await ReminderClockTests.remindersAsync(host), 0).dueAt);
    await host.engine.shutdown();
  }

  private static async stopAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    host.adapter.holdUntilAbort = true;
    const stopped = await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} go on`, null, null, [], [teammate.id]));
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(Listed.at(stopped.replies, 0).id));
    await host.engine.waitForIdle();
    await host.chats.setMemberSessionAsync(new ChatMemberParams(chat.id, teammate.id), null, false, null);
    host.adapter.holdUntilAbort = false;
  }

  private static async cancelAsync(host: CoreHost, chat: Chat, text: string): Promise<readonly ChatReminder[]> {
    const { reminders } = await host.engine.listRemindersAsync(new ChatIdParams(chat.id));
    const reminder = Listed.at(reminders.filter(t => t.text === text), 0);
    return (await host.engine.cancelReminderAsync(new ReminderCancelParams(chat.id, reminder.id))).reminders;
  }

  private static once(id: string = "c0ffee01", prompt: string = "Check the runs", minutes: number = 10): TurnReminder {
    return new TurnReminder(id, "3 7 22 12 *", false, prompt, true, minutes * ReminderClockTests.minute);
  }

  private static repeating(id: string = "c0ffee01"): TurnReminder {
    return new TurnReminder(id, "0 * * * *", true, "Check the runs", true, ReminderClockTests.due);
  }

  private static openedOn(host: CoreHost): readonly string[] {
    const opened: string[] = [];
    host.adapter.openSessionAsync = (_request, reminder) => {
      const openedAt = host.timer.now();
      opened.push(reminder.id);
      host.adapter.sessionOpenedAt = () => openedAt;
      return Promise.resolve();
    };
    return opened;
  }

  private static async setAsync(host: CoreHost, chat: Chat, teammate: Teammate | null, ...reminders: TurnReminder[]): Promise<Message> {
    const sent = await host.engine.sendAsync(Object.isNull(teammate) ? await ReminderClockTests.paramsAsync(host, chat, "Set a reminder")
      : new MessageSendParams(chat.id, `@${teammate.name} set a reminder`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(Listed.at(sent.replies, 0).id);
    Assert.isNotNull(reply);
    await host.adapter.lastListener?.onRemindersAsync?.(new ReminderReport(reply.provenance?.nativeSessionId ?? "none", 0, host.timer.now(),
      [...reminders, ReminderClockTests.later]));
    return reply;
  }

  private static async paramsAsync(host: CoreHost, chat: Chat, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chat.id, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static async passAsync(host: CoreHost, minutes: number): Promise<void> {
    await ReminderClockTests.waitsAsync(host);
    host.timer.advance(minutes * ReminderClockTests.minute);
    await ReminderClockTests.waitsAsync(host);
  }

  private static async waitsAsync(host: CoreHost): Promise<void> {
    const interval = Resources.reminderCheckInterval;
    while (host.timer.pendingWithin(interval) === host.timer.pendingWithin(interval - 1))
      await host.timer.delayed;
  }

  private static async remindersAsync(host: CoreHost): Promise<readonly SessionReminder[]> {
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json FROM sessionReminders ORDER BY json ->> '$.reminderId'"));
    return rows.map(t => SessionReminder.fromJson(JSON.parse(t.readString("json")))).filter(t => Object.isNull(t.endedAt));
  }

  private static async storedAsync(host: CoreHost): Promise<string> {
    return (await ReminderClockTests.remindersAsync(host)).map(t => t.reminder.id).join(",");
  }

  private static async messagesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return await host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const provider = await host.createProviderAsync("fake", name);
    return await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
  }

  private static viewOf(message: Message | undefined): string {
    return JSON.stringify(JsonReader.fromValue(message?.details[0]?.payload).toJson()[ProtocolResources.wakeTaskField]);
  }

  private static engineOf(host: CoreHost): ChatEngine {
    return new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events,
      undefined, undefined, host.log, undefined, null, null, null, null, null, null, null, undefined, undefined, host.timer);
  }
}
