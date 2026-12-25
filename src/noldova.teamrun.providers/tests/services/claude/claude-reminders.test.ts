/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";

import type { HookInput, HookJSONOutput, SessionCronSummary } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ReminderReport, TurnReminder, TurnRequest, TurnWake, WakeTurn } from "@noldova/teamrun.core";
import { MessageAttachment, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { ClaudeChat, ClaudeDiagnostics, ClaudeHiddenListener, ClaudeLaunch, ClaudeReminders, Resources, SecretMask } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FakeClaudeQuery } from "../../fixtures/fake-claude-query.fixture.js";
import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { IdleLimit } from "../../fixtures/idle-limit.fixture.js";
import { LocalChatServer } from "../../fixtures/local-chat-server.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { RecordingTurnListener } from "../../fixtures/recording-turn-listener.fixture.js";
import { SdkMessages } from "../../fixtures/sdk-messages.fixture.js";
import { StampedStep } from "../../fixtures/stamped-step.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WaitForCloseStep } from "../../fixtures/wait-for-close-step.fixture.js";
import { WaitForInputStep } from "../../fixtures/wait-for-input-step.fixture.js";

@TestClass
export class ClaudeRemindersTests {
  private static readonly minute: number = 60_000;
  private static readonly day: number = 86_400_000;
  private static readonly now: number = new Date(2026, 11, 22, 7, 0).getTime();

  @TestMethod
  public notesTheRemindersClaudeSetsAndDeletes(): void {
    const reminders = new ClaudeReminders();
    const { now } = ClaudeRemindersTests;

    const noted = [
      reminders.noteTool("CronCreate", { cron: "5 7 22 12 *", prompt: "Check once", recurring: false }, { id: "one" }, now),
      reminders.noteTool("CronCreate", { cron: "0 * * * *", prompt: "Check hourly" }, { id: "two" }, now),
      reminders.noteTool("CronCreate", { cron: "0 0 31 2 *", prompt: "Never", recurring: true }, { id: "three" }, now),
      reminders.noteTool("ScheduleWakeup", { delaySeconds: 600, prompt: "Look again" }, {}, now),
      reminders.noteTool("ScheduleWakeup", { stop: true }, {}, now)
    ];
    const set = [...reminders.waiting];
    const deleted = reminders.noteTool("CronDelete", { id: "one" }, {}, now);

    Assert.areEqual("true,true,false,false,false,true", [...noted, deleted].join(","));
    Assert.areEqual(JSON.stringify([
      new TurnReminder("one", "5 7 22 12 *", false, "Check once", true, now + 5 * ClaudeRemindersTests.minute),
      new TurnReminder("two", "0 * * * *", true, "Check hourly", true, now + 60 * ClaudeRemindersTests.minute, 7 * ClaudeRemindersTests.day)
    ]), JSON.stringify(set));
    Assert.areEqual("two", reminders.waiting.map(t => t.id).join(","));
    Assert.areEqual("one|", [reminders.takeRemoved().join(","), reminders.takeRemoved().join(",")].join("|"));
  }

  @TestMethod
  @TestData("2.1.329", 7)
  @TestData("no version", 7)
  @TestData("2.1.330", 30)
  public keepsARepeatingReminderForAsLongAsTheVersionThatSetItDoes(version: string, days: number): void {
    const reminders = new ClaudeReminders();
    const { now, day } = ClaudeRemindersTests;
    reminders.noteVersion(version);
    reminders.noteTool("CronCreate", { cron: "0 * * * *", prompt: "Check hourly" }, { id: "one" }, now);
    reminders.noteVersion(version === "2.1.330" ? "2.1.329" : "2.1.330");

    reminders.read([ClaudeRemindersTests.cron("one", "0 * * * *", true, "Check hourly"), ClaudeRemindersTests.cron("two", "5 7 22 12 *", false, "Once")], now);

    Assert.areEqual(JSON.stringify([days * day, null]), JSON.stringify(reminders.waiting.map(t => t.lifetime)));
  }

  @TestMethod
  public keepsTheOwnWholePromptOfEachOfTwoRemindersThatStartAlike(): void {
    const reminders = new ClaudeReminders();
    const { now } = ClaudeRemindersTests;
    const start = "x".repeat(1_000);
    const ids = ["first", "second"];
    for (const id of ids)
      reminders.noteTool("CronCreate", { cron: "5 7 22 12 *", prompt: start + id, recurring: false }, { id }, now);

    reminders.read(ids.map(t => ClaudeRemindersTests.cron(t, "5 7 22 12 *", false, `${start}… [+6 chars]`)), now);

    Assert.areEqual(ids.join(","), reminders.waiting.map(t => t.prompt.slice(1_000)).join(","));
  }

  @TestMethod
  public countsAReminderSetByCronCreateAsRestoredWhenAWakeupHadTheSamePrompt(): void {
    const reminders = new ClaudeReminders();
    const { now } = ClaudeRemindersTests;
    reminders.noteTool("ScheduleWakeup", { delaySeconds: 600, prompt: "Look again" }, {}, now);

    reminders.noteTool("CronCreate", { cron: "5 7 22 12 *", prompt: "Look again", recurring: false }, { id: "one" }, now);
    const created = reminders.waiting.map(t => t.isRestored);
    reminders.read([ClaudeRemindersTests.cron("one", "5 7 22 12 *", false, "Look again"),
      ClaudeRemindersTests.cron("two", "10 7 22 12 *", false, "Look again")], now);

    Assert.areEqual("true|true,false", [created.join(","), reminders.waiting.map(t => t.isRestored).join(",")].join("|"));
  }

  @TestMethod
  public readsTheListAtTheEndOfATurnWithTheWholePromptAndTheDueTimeItKnew(): void {
    const reminders = new ClaudeReminders();
    const { now, minute } = ClaudeRemindersTests;
    const long = "x".repeat(1_200);
    reminders.noteTool("CronCreate", { cron: "5 7 22 12 *", prompt: long, recurring: false }, { id: "one" }, now);
    reminders.noteTool("ScheduleWakeup", { delaySeconds: 600, prompt: "Look again" }, {}, now);

    reminders.read([
      ClaudeRemindersTests.cron("one", "5 7 22 12 *", false, `${long.slice(0, 1_000)}… [+200 chars]`),
      ClaudeRemindersTests.cron("two", "10 7 22 12 *", false, "Look again"),
      ClaudeRemindersTests.cron("three", "15 7 * * *", true, "Unknown start… [+3 chars]"),
      ClaudeRemindersTests.cron("four", "not a schedule", true, "Check"),
      ClaudeRemindersTests.cron("five", "15 7 * * *", true, " ")
    ], now + 6 * minute);

    Assert.areEqual(JSON.stringify([
      new TurnReminder("one", "5 7 22 12 *", false, long, true, now + 5 * minute),
      new TurnReminder("two", "10 7 22 12 *", false, "Look again", false, now + 10 * minute),
      new TurnReminder("three", "15 7 * * *", true, "Unknown start", true, now + 15 * minute, 7 * ClaudeRemindersTests.day)
    ]), JSON.stringify(reminders.waiting));
  }

  @TestMethod
  @TestData("nothing", null, false, 0)
  @TestData("one due in ten minutes", 10, false, 15)
  @TestData("a repeating one due in ten minutes", 10, true, 45)
  @TestData("one due in more than seventy minutes", 71, false, 0)
  @TestData("one that is long past", -10, false, 0)
  public asksTheSessionToStayOpenOnlyForAReminderThatIsNear(name: string, due: number | null, repeats: boolean, minutes: number): void {
    const reminders = new ClaudeReminders();
    const { now, minute } = ClaudeRemindersTests;
    if (!Object.isNull(due))
      reminders.expect(new TurnReminder("one", "* * * * *", repeats, "Check", true, now + due * minute));

    Assert.areEqual(minutes * minute, reminders.openFor(now), name);
  }

  @TestMethod
  public async startsTheTurnOfAReminderThatIsDueAfterTheIdleLimitAndClosesAfterwards(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    const fires = new GateStep();
    const query = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "I'll check later.")),
      fires,
      SdkMessages.assistant("33333333-3333-3333-3333-333333332020", [SdkMessages.text("The runs passed")], "claude-opus-5"),
      SdkMessages.success("s-cron", "The runs passed"),
      new WaitForCloseStep()
    ]);
    host.factory.next = query;
    const due = new Date(50 * ClaudeRemindersTests.minute);
    const cron = { id: "c0ffee01", schedule: `${due.getMinutes()} ${due.getHours()} ${due.getDate()} ${due.getMonth() + 1} *`, recurring: false,
      prompt: "Check the runs." };

    try {
      await adapter.runTurn(host.createRequest("Remind yourself"), listener, new AbortController().signal);
      await ClaudeRemindersTests.hookAsync(host, "PostToolUse", { tool_name: "CronCreate",
        tool_input: { cron: cron.schedule, prompt: cron.prompt, recurring: false }, tool_response: { id: cron.id }, tool_use_id: "toolu_cron" });
      await ClaudeRemindersTests.hookAsync(host, "Stop", { stop_hook_active: false, session_crons: [cron] });
      await ClaudeRemindersTests.hookAsync(host, "Stop", { stop_hook_active: false });
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The chat did not start its idle limit.");
      await Wait.until(() => host.idleTimer.pending > 0, "The chat did not wait for its reminder.");
      const early = [query.closeCount, adapter.sessionOpenedAt("s-cron"), adapter.sessionOpenedAt("s-none")];
      fires.open();
      await Wait.until(() => listener.wakes.length === 1, "No turn started for the reminder.");
      await ClaudeRemindersTests.hookAsync(host, "Stop", { stop_hook_active: false, session_crons: [] });
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The chat did not start its idle limit after the reminder.");
      await Wait.until(() => query.closeCount === 1, "The chat did not close after the reminder.");

      Assert.areEqual(JSON.stringify([0, 0, null]), JSON.stringify(early));
      const reminder = new TurnReminder(cron.id, cron.schedule, false, cron.prompt, true, due.getTime());
      Assert.areEqual(JSON.stringify([new ReminderReport("s-cron", 0, 0, [reminder], 0, false), new ReminderReport("s-cron", 0, 0, [reminder])]),
        JSON.stringify(listener.reminders));
      Assert.isNull(adapter.sessionOpenedAt("s-cron"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async closesAnIdleSessionWhoseReminderDidNotFireInTime(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForCloseStep()]);
    host.factory.next = query;
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 3 * ClaudeRemindersTests.minute);

    try {
      await adapter.openSessionAsync(host.createRequest("Note", null, "s-cron"), reminder, new RecordingTurnListener(), new AbortController().signal);
      await adapter.openSessionAsync(host.createRequest("Note", null, "s-cron"), reminder, new RecordingTurnListener(), new AbortController().signal);
      const opened = [host.factory.queries.length, host.factory.lastOptions?.resume, adapter.sessionOpenedAt("s-cron"), query.inputs.length];
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The session did not start its idle limit.");
      await Wait.until(() => query.closeCount === 1, "The session did not close.");

      Assert.areEqual(JSON.stringify([1, "s-cron", 0, 0]), JSON.stringify(opened));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async keepsAnOpenedSessionPastTheIdleLimitUntilItsReminderIsOverdue(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const query = new FakeClaudeQuery([new WaitForCloseStep()]);
    host.factory.next = query;
    const { minute } = ClaudeRemindersTests;
    const due = host.timings.idleLimit + 30 * minute;
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, due);

    try {
      await adapter.openSessionAsync(host.createRequest("Note", null, "s-cron"), reminder, new RecordingTurnListener(), new AbortController().signal);
      await IdleLimit.elapseAsync(host.idleTimer, host.timings.idleLimit, "The session did not start its idle limit.");
      await Wait.until(() => host.idleTimer.pendingWithin(35 * minute) > 0, "The session did not wait for its reminder.");
      const early = query.closeCount;
      host.idleTimer.advance(35 * minute);
      await Wait.until(() => query.closeCount === 1, "The session did not close after its reminder's time.");

      Assert.areEqual(0, early);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async opensASessionOnItsProvidersModelServerAndProfile(): Promise<void> {
    using host = new ClaudeTestHost();
    await using server = await LocalChatServer.start();
    const adapter = host.createAdapter();
    const provider = host.createProvider().withServerAddress(server.address);
    host.factory.next = new FakeClaudeQuery([new WaitForCloseStep()]);
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0);

    try {
      await adapter.openSessionAsync(host.createRequest("Note", provider, "s-cron"), reminder, new RecordingTurnListener(), new AbortController().signal);

      Assert.areEqual(JSON.stringify([server.address, LocalChatServer.MODEL, true]),
        JSON.stringify([host.factory.lastOptions?.env?.["ANTHROPIC_BASE_URL"], host.factory.lastOptions?.model,
          existsSync(provider.profileDir ?? String.empty)]));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(null)
  @TestData("fast")
  public async opensNoSessionOnceItsOpeningIsStopped(speed: string | null): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0);

    try {
      await adapter.openSessionAsync(host.createRequest("Note", null, "s-cron", null, null, speed), reminder, new RecordingTurnListener(), AbortSignal.abort());

      Assert.isNull(adapter.sessionOpenedAt("s-cron"));
      Assert.areEqual(String.empty, host.factory.promptTexts.join(","));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async writesToTheLogWhyItStoppedReadingTheSharedServersOfASessionItOpened(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const query = new FakeClaudeQuery([new WaitForCloseStep()]);
    query.serversErrors = { docs: "refused" };
    host.factory.next = query;
    const listener = new RecordingTurnListener();
    listener.sharedFailureError = new Error("the note wasn't kept");
    const asked = host.createRequest("Note", null, "s-cron");
    const docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
    const request = new TurnRequest(null, asked.workingDirectory, asked.prompt, asked.requested, "s-cron", [], null, null, {}, false, null, [docs]);
    const failed = Resources.formatClaudeServerSettleFailed("the note wasn't kept");

    try {
      await adapter.openSessionAsync(request, new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0), listener, new AbortController().signal);
      await Wait.until(() => log.lines.includes(failed), "The log did not get the reason.");

      Assert.areEqual(0, adapter.sessionOpenedAt("s-cron"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public waitsForNoReminderInAChatWithoutAProcess(): void {
    const chat = new ClaudeChat(new ClaudeLaunch(), 10, 1, 50, () => undefined, () => Promise.resolve());

    chat.waitForReminder("s-cron", new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0), new RecordingTurnListener());

    Assert.isNull(chat.sessionId);
  }

  @TestMethod
  public async opensNoSessionWithoutOneToResumeOrWithoutClaudeCode(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const absent = host.createAdapter(host.environment, null);
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0);
    const listener = new RecordingTurnListener();

    try {
      await adapter.openSessionAsync(host.createRequest("Note"), reminder, listener, new AbortController().signal);

      Assert.areEqual(0, host.factory.queries.length);
      await Assert.throwsAsync(() => absent.openSessionAsync(host.createRequest("Note", null, "s-cron"), reminder, listener, new AbortController().signal),
        Error);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async startsTheTurnOfAReminderInASessionThatOpensWhileAMessageArrivesInTheSameSession(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "Here")), new WaitForCloseStep()]);
    const reminder = new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 3 * ClaudeRemindersTests.minute);

    try {
      const opening = adapter.openSessionAsync(host.createRequest("Note", null, "s-cron"), reminder, new RecordingTurnListener(), new AbortController().signal);
      await adapter.runTurn(host.createRequest("Hello", null, "s-cron"), new RecordingTurnListener(), new AbortController().signal);
      await opening;

      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual("Hello", host.factory.promptTexts.join(","));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async opensNoSecondProcessForASessionWhoseMessageItsProcessHasNotAnsweredYet(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const ready = new GateStep();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), ready, SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "Here")), new WaitForCloseStep()]);
    const listener = new RecordingTurnListener();

    try {
      const turn = adapter.runTurn(host.createRequest("Hello", null, "s-cron"), listener, new AbortController().signal);
      await Wait.until(() => host.factory.promptTexts.length === 1, "The message wasn't sent.");
      const early = adapter.sessionOpenedAt("s-cron");
      await adapter.openSessionAsync(host.createRequest("Note", null, "s-cron"), new TurnReminder("c0ffee01", "0 1 * * *", false, "Check", true, 0),
        new RecordingTurnListener(), new AbortController().signal);
      host.idleTimer.advance(5);
      ready.open();
      await turn;
      await ClaudeRemindersTests.hookAsync(host, "Stop", { stop_hook_active: false, session_crons: [] });

      Assert.areEqual(0, early);
      Assert.areEqual(1, host.factory.queries.length);
      Assert.areEqual(JSON.stringify([new ReminderReport("s-cron", 0, 5, [], 5)]), JSON.stringify(listener.reminders));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async dropsACancelledReminderWithoutAReplyAndStillAnswersTheNextMessage(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.wakeTurn = new WakeTurn({});
    listener.cancelledReminders.push("Check the runs.");
    const fires = new GateStep();
    host.factory.next = new FakeClaudeQuery([
      new WaitForInputStep(),
      SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "I'll check later.")),
      fires,
      SdkMessages.init("s-cron", "none", null, []),
      SdkMessages.success("s-cron", String.empty),
      new WaitForInputStep(),
      new StampedStep(SdkMessages.assistant("33333333-3333-3333-3333-333333332021", [SdkMessages.text("Here I am")], "claude-opus-5")),
      new StampedStep(SdkMessages.success("s-cron", "Here I am")),
      new WaitForCloseStep()
    ]);

    try {
      await adapter.runTurn(host.createRequest("Remind yourself"), listener, new AbortController().signal);
      const others = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "Check something else." });
      const refused = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "Check the runs." });
      fires.open();
      const next = await adapter.runTurn(host.createRequest("Are you there?", null, "s-cron"), listener, new AbortController().signal);

      Assert.areEqual("{}", JSON.stringify(others));
      Assert.areEqual(JSON.stringify({ decision: "block", reason: "The person cancelled this reminder in TeamRun.",
        hookSpecificOutput: { hookEventName: "UserPromptSubmit", suppressOriginalPrompt: true } }), JSON.stringify(refused));
      Assert.areEqual(JSON.stringify(["Check something else.", "Check the runs."]), JSON.stringify(listener.askedReminders));
      Assert.areEqual(0, listener.wakes.length);
      Assert.isNull(next.error);
      Assert.isTrue(listener.texts.includes("Here I am"));
      Assert.areEqual(1, host.factory.queries.length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData("# Autonomous loop check\n\nYou're being invoked on a timer", true)
  @TestData("# Autonomous loop tick (dynamic pacing)\n\nRun the autonomous check", true)
  @TestData("# /loop tick \u2014 tasks from /work/.claude/loop.md\n\nLook at the build", true)
  @TestData("# Autonomous loops in my notes", false)
  @TestData("/loop Check the build", false)
  public knowsTheTextClaudeCodeMakesFromAMarkOfALoopWithoutAText(asked: string, isMade: boolean): void {
    const marks = ["<<autonomous-loop>>", "<<autonomous-loop-dynamic>>", "<<loop.md>>", "<<loop.md-dynamic>>"];

    Assert.areEqual(JSON.stringify([asked, ...isMade ? marks : []]), JSON.stringify(ClaudeReminders.promptsOf(asked)));
  }

  @TestMethod
  public async dropsACancelledLoopsReminderWhosePromptClaudeCodeKeepsAsAMark(): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.cancelledReminders.push("<<autonomous-loop-dynamic>>");
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "Done")), new WaitForCloseStep()]);

    try {
      await adapter.runTurn(host.createRequest("Remind yourself"), listener, new AbortController().signal);
      const refused = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "# Autonomous loop check\n\nYou're being invoked on a timer." });

      Assert.isTrue(JSON.stringify(refused).includes("block"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async neverDropsAMessageOfThePersonWithTheWordsOfACancelledReminder(hasPicture: boolean): Promise<void> {
    using host = new ClaudeTestHost();
    const adapter = host.createAdapter();
    const listener = new RecordingTurnListener();
    listener.cancelledReminders.push("Check the runs.");
    const answers = new GateStep();
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cron", "none", null, []), answers,
      new StampedStep(SdkMessages.success("s-cron", "They passed")), new WaitForCloseStep()]);
    const path = host.directory.resolve("runs.png");
    writeFileSync(path, "png");
    const request = new TurnRequest(null, host.directory.path, "Check the runs.", new RequestedSettings("claude", null, null, null, null, false, null), null,
      hasPicture ? [new MessageAttachment("runs.png", "image/png", 3, path)] : []);

    try {
      const turn = adapter.runTurn(request, listener, new AbortController().signal);
      await answers.reached;
      const own = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "Check the runs." });
      answers.open();
      const result = await turn;
      const later = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "Check the runs." });

      Assert.areEqual("{}", JSON.stringify(own));
      Assert.isNull(result.error);
      Assert.areEqual(JSON.stringify(["Check the runs."]), JSON.stringify(listener.askedReminders));
      Assert.isTrue(JSON.stringify(later).includes("block"));
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async runsAReminderAndSaysSoInTheLogWhenItsCancellationCannotBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const listener = new RecordingTurnListener();
    listener.reminderFailure = new Error("The disk is full");
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "Done")), new WaitForCloseStep()]);

    try {
      await adapter.runTurn(host.createRequest("Remind yourself"), listener, new AbortController().signal);
      const answer = await ClaudeRemindersTests.hookAsync(host, "UserPromptSubmit", { prompt: "Check the runs." });

      Assert.areEqual("{}", JSON.stringify(answer));
      Assert.areEqual(1, log.lines.filter(t => t.startsWith("Whether a reminder of Claude session s-cron was cancelled couldn't be read")).length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async writesRemindersThatCouldNotBeKeptToTheLog(): Promise<void> {
    using host = new ClaudeTestHost();
    const log = new RecordingLog();
    const adapter = host.createAdapter(host.environment, host.command, host.timings, undefined, log);
    const listener = new RecordingTurnListener();
    listener.reminderFailure = new Error("The disk is full");
    host.factory.next = new FakeClaudeQuery([new WaitForInputStep(), SdkMessages.init("s-cron", "none", null, []),
      new StampedStep(SdkMessages.success("s-cron", "Done")), new WaitForCloseStep()]);

    try {
      await adapter.runTurn(host.createRequest("Remind yourself"), listener, new AbortController().signal);
      await ClaudeRemindersTests.hookAsync(host, "Stop", { stop_hook_active: false, session_crons: [] });

      Assert.areEqual(1, log.lines.filter(t => t.startsWith("The waiting reminders of Claude session s-cron weren't kept")).length);
    }
    finally { await adapter.shutdown(); }
  }

  @TestMethod
  public async hidesAKeyInAReminderInAReplyAndInAWake(): Promise<void> {
    const key = "sk-hidden-reminder-key";
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask(key));
    const inner = new RecordingTurnListener();
    const woken = new RecordingTurnListener();
    inner.wakeTurn = new WakeTurn({});
    const followed = inner.wakeTurn.follow(woken, new AbortController().signal);
    const hidden = new ClaudeHiddenListener(inner, diagnostics);
    const report = new ReminderReport("s-1", 1, 2, [new TurnReminder("one", "* * * * *", true, `Use ${key}`, true, 3, 9)], 4, false, ["two"]);

    await hidden.onRemindersAsync(report);
    const wake = await hidden.onWakeAsync(new TurnWake(null, null));
    await wake?.onRemindersAsync(report);
    const shown = inner.reminders.flatMap(t => t.reminders.map(u => u.prompt)).join();
    inner.cancelledReminders.push(shown);
    const refused = [await hidden.refusesReminderAsync([`Use ${key}`]), await wake?.refusesReminderAsync([`Use ${key}`])];

    Assert.areEqual(JSON.stringify([[true, false], [shown], [shown]]), JSON.stringify([refused, inner.askedReminders, woken.askedReminders]));
    Assert.areEqual(1, inner.reminders.length);
    Assert.areEqual(1, woken.reminders.length);
    Assert.areEqual(JSON.stringify([4, false, ["two"], 9]),
      JSON.stringify(inner.reminders.flatMap(t => [t.readyAt, t.isWhole, t.removedIds, ...t.reminders.map(u => u.lifetime)])));
    Assert.isFalse(JSON.stringify([inner.reminders, woken.reminders]).includes(key));
    Assert.isFalse(Object.isNull(followed));
  }

  private static cron(id: string, schedule: string, recurring: boolean, prompt: string): SessionCronSummary {
    return { id, schedule, recurring, prompt };
  }

  private static async hookAsync(host: ClaudeTestHost, name: "PostToolUse" | "Stop" | "UserPromptSubmit", fields: object): Promise<HookJSONOutput | undefined> {
    const input = { hook_event_name: name, session_id: "s-cron", transcript_path: String.empty, cwd: host.directory.path, ...fields } as HookInput;
    return await host.factory.queries.at(0)?.options?.hooks?.[name]?.[0]?.hooks[0]?.(input, undefined, { signal: new AbortController().signal });
  }
}
