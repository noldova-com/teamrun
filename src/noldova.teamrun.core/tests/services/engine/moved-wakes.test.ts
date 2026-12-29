/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, type ITurnListener, ReminderReport, Resources, TaskEnd, TaskStart, TurnDetail, TurnOutcome, TurnReminder, TurnResult, TurnWake,
  UsageLimit } from "@noldova/teamrun.core";
import {
  BackgroundTaskStatus, type Chat, ChatIdParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, DetailKind, Harness, type Message, MessageAuthor,
  MessageListParams, MessageSendParams, ObservedSettings, type Provider, ProviderEnabledParams, ReminderCancelParams, SubAgent, SubAgentStatus,
  type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

class MovedTeam {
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
}

@TestClass
export class MovedWakesTests {
  @TestMethod
  @TestData(BackgroundTaskStatus.Failed, 3, null, "exited with code 3")
  @TestData(BackgroundTaskStatus.Failed, null, null, "ended as failed")
  @TestData(BackgroundTaskStatus.Stopped, null, null, "was stopped")
  @TestData(BackgroundTaskStatus.Ended, null, "Claude Code started again.", "was ended: Claude Code started again")
  public async bringsACommandsEndToTheTeammatesNewAccountOnce(status: BackgroundTaskStatus, exitCode: number | null, reason: string | null,
    ending: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve(), null, true, "Run the tests"));
    await MovedWakesTests.moveAsync(host, team);
    await MovedWakesTests.askAsync(host, team, "ask two");

    old.onTaskOutput("item-1", "first line\nlast line\n\n");
    await old.onTaskEndedAsync(new TaskEnd("item-1", status, exitCode, reason));
    const wake = await old.onWakeAsync(new TurnWake("item-1", "npm test", false, "Run the tests"));
    await host.engine.waitForIdle();

    const { prompt } = Listed.at(host.adapter.requests, -1);
    Assert.isNull(wake);
    Assert.areEqual("Work null,Spare null,Spare session-2", MovedWakesTests.ranOn(host));
    Assert.isTrue(prompt.includes(`Your background command "Run the tests" (item-1) ${ending}. Its last lines:\nfirst line\nlast line`), prompt);
    Assert.isFalse((await MovedWakesTests.repliesAsync(host, team)).some(t => t.details.some(u => u.text === Resources.wakeExceedsLaunch)));
  }

  @TestMethod
  public async bringsEveryCommandAWakeNamesToTheTeammatesNewAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      for (const [id, command] of [["item-1", "npm test"], ["item-2", "npm run build"]] as const)
        await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart(id, command, () => Promise.resolve()));
    };
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    await MovedWakesTests.moveAsync(host, team);

    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await old.onTaskEndedAsync(new TaskEnd("item-2", BackgroundTaskStatus.Failed, 2));
    const wake = await old.onWakeAsync(new TurnWake("item-1", "npm test", false, null, false, true, ["item-1", "item-2"], false, [],
      new Map([["item-1", "npm test"], ["item-2", "npm run build"]])));
    await host.engine.waitForIdle();

    const told = host.adapter.requests.slice(1).map(t => t.prompt).join("\n");
    Assert.isNull(wake);
    Assert.areEqual(2, told.split('Your background command "npm test" (item-1) exited with code 0').length, told);
    Assert.areEqual(2, told.split('Your background command "npm run build" (item-2) exited with code 2').length, told);
  }

  @TestMethod
  @TestData(true, false, "The whole review.\nTwo faults.")
  @TestData(false, false, "Agent ended")
  @TestData(false, true, "without a summary")
  public async bringsASubAgentsResultToTheTeammatesNewAccountOnce(speaks: boolean, isSilent: boolean, told: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const agent = new SubAgent("call-1", null, "Review it", null, SubAgentStatus.Running, true);
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onDetailAsync(new TurnDetail(DetailKind.SubAgent, "Review it", agent.toJson(), "agent-1"));
      await host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("item-1", "Review it", () => Promise.resolve(), "call-1"));
      if (speaks)
        await host.adapter.lastListener?.onDetailAsync(new TurnDetail(DetailKind.Note, "The whole review.\nTwo faults.", null, "said-1", "agent-1"));
    };
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    await MovedWakesTests.moveAsync(host, team);

    await old.onDetailAsync(new TurnDetail(DetailKind.SubAgent, "Review it",
      agent.with({ status: SubAgentStatus.Completed, summary: isSilent ? null : "Agent ended" }).toJson(), "agent-1"));
    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Completed));
    const wake = await old.onWakeAsync(TurnWake.subAgent("item-1", "Review it"));
    await host.engine.waitForIdle();

    const { prompt } = Listed.at(host.adapter.requests, -1);
    Assert.isNull(wake);
    Assert.areEqual("Work null,Spare null", MovedWakesTests.ranOn(host));
    Assert.isTrue(prompt.includes('Your sub-agent "Review it" (item-1) ended as completed'), prompt);
    Assert.isTrue(prompt.includes(told), prompt);
  }

  @TestMethod
  @TestData(false, 0)
  @TestData(true, 1)
  public async startsTheTurnOfAReminderOnTheTeammatesNewAccountWithItsWholeText(repeats: boolean, left: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    const due = host.timer.now();
    await old.onRemindersAsync?.(new ReminderReport("session-1", 0, due, [new TurnReminder("c0ffee01", "0 7 * * *", repeats, "Check the runs\nand tell me", true, due)]));
    await MovedWakesTests.moveAsync(host, team);

    const wake = await old.onWakeAsync(new TurnWake(null, null));
    await host.engine.waitForIdle();

    const waiting = await host.engine.listRemindersAsync(new ChatIdParams(team.chat.id));
    Assert.isNull(wake);
    Assert.areEqual("Work null,Spare null", MovedWakesTests.ranOn(host));
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("Check the runs\nand tell me"));
    Assert.areEqual(left, waiting.reminders.length);
    await host.engine.shutdown();
  }

  @TestMethod
  public async startsTheTurnOnTheNextAccountWhenTheOldOneIsFullThoughNoReplyMovedYet(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(team.alice.id, { sustain: true, fallbacks: [new TeammateFallback(team.spare.id, null, null)] }));
    const old = await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve()));
    host.adapter.limits.set(team.work.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await MovedWakesTests.askAsync(host, team, "ask two");

    const wake = await old.onWakeAsync(new TurnWake("item-1", "npm test"));
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("Work null,Work session-1,Spare null,Spare session-3", MovedWakesTests.ranOn(host));
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("exited with code 0, with no output."));
  }

  @TestMethod
  @TestData("wake")
  @TestData("reminder")
  public async startsTheTurnOnTheNextAccountWithTheModelAndEffortChosenForTheChat(reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const fallbacks = [new TeammateFallback(team.spare.id, "fake-small", "medium")];
    await host.teammates.updateAsync(TeammateUpdateParams.of(team.alice.id, { sustain: true, fallbacks }));
    await host.chats.addMemberAsync(new ChatMemberParams(team.chat.id, team.alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(team.chat.id, team.alice.id, new ChatMemberSettings("fake-large", "high")));
    const old = await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve()));
    const due = host.timer.now();
    if (reason === "reminder")
      await old.onRemindersAsync?.(new ReminderReport("session-1", 0, due, [new TurnReminder("c0ffee01", "0 7 * * *", false, "Check the runs", true, due)]));
    host.adapter.limits.set(team.work.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await MovedWakesTests.askAsync(host, team, "ask two");
    const before = host.adapter.requests.length;

    const wake = await old.onWakeAsync(reason === "wake" ? new TurnWake("item-1", "npm test") : new TurnWake(null, null));
    await host.engine.waitForIdle();

    const woken = host.adapter.requests.slice(before);
    Assert.isNull(wake);
    Assert.areEqual("Spare fake-large high", woken.map(t => `${String(t.provider?.label)} ${String(t.requested.model)} ${String(t.requested.effort)}`).join("|"));
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("command")
  @TestData("one-time reminder")
  @TestData("repeating reminder")
  public async startsTheTurnOnTheNextAccountOnceTheOldOneIsTurnedOff(reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(team.alice.id, { sustain: true, fallbacks: [new TeammateFallback(team.spare.id, null, null)] }));
    const old = await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve()));
    const due = host.timer.now();
    if (reason !== "command")
      await old.onRemindersAsync?.(new ReminderReport("session-1", 0, due,
        [new TurnReminder("c0ffee01", "0 7 * * *", reason === "repeating reminder", "Check the runs", true, due)]));
    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Completed, 0));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(team.work.id, false));

    const wake = await old.onWakeAsync(reason === "command" ? new TurnWake("item-1", "npm test") : new TurnWake(null, null));
    await host.engine.waitForIdle();

    const { prompt } = Listed.at(host.adapter.requests, -1);
    Assert.isNull(wake);
    Assert.areEqual("Work,Spare", host.adapter.requests.map(t => String(t.provider?.label)).join(","));
    Assert.isTrue(prompt.includes(reason === "command" ? "exited with code 0, with no output." : "Check the runs"), prompt);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async showsACommandsResultInTheChatWithTheReasonWhenNoAccountCanReply(sustains: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(team.alice.id,
      { sustain: sustains, fallbacks: [new TeammateFallback(team.spare.id, null, null)] }));
    const old = await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve(), null, true, "Run the tests"));
    old.onTaskOutput("item-1", "last line\n");
    await old.onTaskEndedAsync(new TaskEnd("item-1", BackgroundTaskStatus.Failed, 3));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(team.work.id, false));
    if (sustains)
      await host.providers.setEnabledAsync(new ProviderEnabledParams(team.spare.id, false));

    const wake = await old.onWakeAsync(new TurnWake("item-1", "npm test", false, "Run the tests"));
    await host.engine.waitForIdle();

    const shown = Listed.at(await host.messages.listAsync(new MessageListParams(team.chat.id, null)), -1);
    Assert.isNull(wake);
    Assert.areEqual("Work null", MovedWakesTests.ranOn(host));
    const [text, reason] = shown.details.map(t => t.text ?? "");
    Assert.isTrue(text?.includes('"Run the tests" (item-1) exited with code 3. Its last lines:\nlast line') === true, text);
    Assert.areEqual("This chat wasn't woken: the provider that asked for it is turned off or signed out.", reason);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsNothingForATurnWithoutAReasonOnceItsAccountIsTurnedOff(sustains: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    await host.teammates.updateAsync(TeammateUpdateParams.of(team.alice.id,
      { sustain: sustains, fallbacks: [new TeammateFallback(team.spare.id, null, null)] }));
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    await host.providers.setEnabledAsync(new ProviderEnabledParams(team.work.id, false));

    const wake = await old.onWakeAsync(new TurnWake(null, null));
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("Work null", MovedWakesTests.ranOn(host));
    Assert.areEqual(1, (await MovedWakesTests.repliesAsync(host, team)).length);
  }

  @TestMethod
  public async tellsTheNewSessionOnceWhichOfTheTeammatesOwnCommandsStillRun(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, team.work.id, Harness.Provider, null, null));
    await MovedWakesTests.startAsync(host, team, new TaskStart("item-1", "npm test", () => Promise.resolve(), null, true, "Run the tests"));
    await MovedWakesTests.startAsync(host, new MovedTeam(team.chat, bob, team.work, team.spare), new TaskStart("item-2", "npm run other", () => Promise.resolve()));
    await MovedWakesTests.moveAsync(host, team);
    await MovedWakesTests.askAsync(host, team, "ask two");
    await MovedWakesTests.askAsync(host, team, "ask three");
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(team.chat.id, team.alice.id, new ChatMemberSettings(null, null, null, null)));
    await MovedWakesTests.startAsync(host, team, new TaskStart("item-3", "npm run third", () => Promise.resolve()));

    const told = Resources.formatRunningCommands(["Run the tests"]);
    Assert.areEqual("false,false,true,false,false", host.adapter.requests.map(t => t.prompt.includes(told)).join(","));
    Assert.areEqual("false,false,true,false,false", host.adapter.requests.map(t => t.prompt.includes("still run.")).join(","));
  }

  @TestMethod
  public async compactsNoSessionTheTeammateHasMovedAwayFrom(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, () => true);
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    await MovedWakesTests.moveAsync(host, team);

    const wake = await old.onWakeAsync(new TurnWake(null, null, true));
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("Work null", MovedWakesTests.ranOn(host));
    Assert.areEqual(1, (await MovedWakesTests.repliesAsync(host, team)).length);
  }

  @TestMethod
  public async bringsWorkItKnowsNothingMoreOfToTheNextSessionWhenTheOldOneReachesMoreThanALaunchWould(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    const seen: (string | undefined)[] = [];

    const wake = await old.onWakeAsync(new TurnWake("item-9", "npm run watch").launchedWith(t => {
      seen.push(t.provider?.label);
      return true;
    }));
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("Work", seen.join(","));
    Assert.areEqual("Work null,Work session-1", MovedWakesTests.ranOn(host));
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(Resources.movedTaskEnding));
  }

  @TestMethod
  public async startsNoTurnOfAReminderThePersonCancelsWhileItIsTakenElsewhere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.askAsync(host, team, "ask one");
    const due = host.timer.now();
    await old.onRemindersAsync?.(new ReminderReport("session-1", 0, due, [new TurnReminder("c0ffee01", "0 7 * * *", false, "Check the runs", true, due)]));
    const reminder = Listed.at((await host.engine.listRemindersAsync(new ChatIdParams(team.chat.id))).reminders, 0);
    let cancelled: Promise<unknown> = Promise.resolve();

    const wake = await old.onWakeAsync(new TurnWake(null, null).launchedWith(() => {
      cancelled = host.engine.cancelReminderAsync(new ReminderCancelParams(team.chat.id, reminder.id));
      return true;
    }));
    await cancelled;
    await host.engine.waitForIdle();

    Assert.isNull(wake);
    Assert.areEqual("Work null", MovedWakesTests.ranOn(host));
    await host.engine.shutdown();
  }

  @TestMethod
  public async bringsACommandsEndForAnEngineThatKeepsNoBackgroundTasks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);
    await engine.sendAsync(new MessageSendParams(team.chat.id, "@Alice ask one", null, null, [], [team.alice.id]));
    await engine.waitForIdle();
    await MovedWakesTests.moveAsync(host, team);

    const wake = await host.adapter.lastListener?.onWakeAsync(new TurnWake("item-1", "npm test"));
    await engine.waitForIdle();

    Assert.isNull(wake ?? null);
    Assert.areEqual("Work null,Spare null", MovedWakesTests.ranOn(host));
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(Resources.movedTaskEnding));
  }

  @TestMethod
  public async leavesATurnToItsSessionsOwnCheckWhenItsReachCantBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const team = await MovedWakesTests.arrangeAsync(host);
    const old = await MovedWakesTests.askAsync(host, team, "ask one");

    const wake = await old.onWakeAsync(new TurnWake("item-9", "npm run watch").launchedWith(() => {
      throw new Error("database is locked");
    }));
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.isNotNull(wake);
    Assert.isTrue(host.log.lines.some(t => t.startsWith(`What a woken turn of chat ${team.chat.id} may reach wasn't read`)));
  }

  private static async arrangeAsync(host: CoreHost): Promise<MovedTeam> {
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, work.id, Harness.Provider, null, null));
    return new MovedTeam(chat, alice, work, spare);
  }

  private static moveAsync(host: CoreHost, team: MovedTeam): Promise<unknown> {
    return host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(team.chat.id, team.alice.id, new ChatMemberSettings(null, null, null, team.spare.id)));
  }

  private static startAsync(host: CoreHost, team: MovedTeam, start: TaskStart): Promise<ITurnListener> {
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      await host.adapter.lastListener?.onTaskStartedAsync(start);
    };
    return MovedWakesTests.askAsync(host, team, "start it");
  }

  private static async askAsync(host: CoreHost, team: MovedTeam, text: string): Promise<ITurnListener> {
    await host.engine.sendAsync(new MessageSendParams(team.chat.id, `@${team.alice.name} ${text}`, null, null, [], [team.alice.id]));
    await host.engine.waitForIdle();
    const { lastListener } = host.adapter;
    Assert.isNotNull(lastListener);
    return lastListener;
  }

  private static ranOn(host: CoreHost): string {
    return host.adapter.requests.map(t => `${t.provider?.label} ${t.resumeNativeSessionId}`).join(",");
  }

  private static async repliesAsync(host: CoreHost, team: MovedTeam): Promise<readonly Message[]> {
    return (await host.messages.listAsync(new MessageListParams(team.chat.id, null))).filter(t => t.author === MessageAuthor.Provider);
  }
}
