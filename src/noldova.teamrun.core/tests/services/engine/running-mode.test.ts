/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, AutomationMode, AutomationSend, ChatEngine, PermissionAnswer, PermissionAsk, Resources } from "@noldova/teamrun.core";
import { type Approval, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, type Chat, ChatIdParams,
  ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams, Harness, type Message, MessageListParams,
  MessageSendParams, MessageStatus, MethodName, Request, SenderAutomation, type Teammate, TeammateCreateParams,
  TeammateUpdateParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { SwitchableTurn } from "../../fixtures/switchable-turn.fixture.js";

@TestClass
export class RunningModeTests {
  private static readonly notes: PermissionAsk = new PermissionAsk("notes.addItem", "Add the note Groceries",
    { module: "notes", subject: null, risk: "Low", details: [] }, false);
  private static readonly outside: PermissionAsk = new PermissionAsk("notes.deleteItem", "Delete the note Groceries",
    { module: "notes", subject: "item-1", risk: "High", details: [] }, false);

  @TestMethod
  public async takesALooserModeInTheRunningReplyAndAllowsOnlyTheOpenRequestThatModeWouldntAsk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true), RunningModeTests.ask("rule", false)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 2);

    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    await host.until("the allowed request", () => turn.answers.length === 1, host.runs());
    const open = await RunningModeTests.openAsync(host, chat);
    const provenance = (await RunningModeTests.replyAsync(host, chat)).provenance;
    const [waiting] = open;
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "no"));
    await turn.endAsync();

    Assert.areEqual("all", turn.taken.join("|"));
    Assert.areEqual("rule", open.map(t => t.summary).join("|"));
    Assert.areEqual("mode: yes|rule: no", turn.answers.join("|"));
    Assert.areEqual("all", provenance?.requested.mode);
    Assert.areEqual(MessageStatus.Completed, (await RunningModeTests.replyAsync(host, chat)).status);
  }

  @TestMethod
  @TestData("refuses")
  @TestData("never offers")
  @TestData("withdrew")
  public async leavesTheReplyInItsModeAndItsRequestOpenWhenItsProviderCantTakeTheLooserMode(how: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)], how !== "never offers");
    turn.answer = () => Promise.resolve(false);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    if (how === "withdrew")
      turn.withdraw();

    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    const open = await RunningModeTests.openAsync(host, chat);
    const running = await RunningModeTests.replyAsync(host, chat);
    const [waiting] = open;
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "yes"));
    await turn.endAsync();

    Assert.areEqual(1, open.length);
    Assert.areEqual("edit", running.provenance?.requested.mode);
    Assert.areEqual(how === "refuses" ? "all" : "", turn.taken.join("|"));
    Assert.areEqual("mode: yes", turn.answers.join("|"));
    Assert.areEqual(MessageStatus.Completed, (await RunningModeTests.replyAsync(host, chat)).status);
  }

  @TestMethod
  @TestData("all")
  @TestData("ask")
  public async stopsAReplyWhoseProviderDoesntConfirmTheModeAndStartsTheNextInIt(chosen: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    turn.answer = () => Promise.reject(new TypeError("Fixture doesn't answer"));
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);

    await RunningModeTests.chooseAsync(host, chat, bob, chosen);
    await turn.endAsync();
    const stopped = await RunningModeTests.replyAsync(host, chat);
    const open = await RunningModeTests.openAsync(host, chat);
    host.adapter.holdTurn = null;
    await RunningModeTests.sendAsync(host, chat, bob);
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.isTrue(stopped.details.some(t => t.text === Resources.formatTurnStopped(Resources.modeUnconfirmed)));
    Assert.isTrue(host.log.lines.includes(Resources.formatModeUnconfirmed(stopped.id, "TypeError")));
    Assert.areEqual("edit", stopped.provenance?.requested.mode);
    Assert.areEqual(0, open.length);
    Assert.isFalse(turn.answers.includes("mode: yes"));
    Assert.areEqual(`edit|${chosen}`, host.adapter.requests.map(t => t.requested.mode).join("|"));
  }

  @TestMethod
  @TestData(null, false)
  @TestData("gone", true)
  public async raisesNothingWhenTheChatFollowsARaisedDefaultOrTheModeIsntOneOfTheProviders(chosen: string | null, isRefused: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    await RunningModeTests.succeedAsync(host, MethodName.TeammateUpdate, TeammateUpdateParams.of(bob.id, { mode: "all" }, bob.providerId).toJson());

    const answer = await host.dispatcher.dispatch(new Request("choice", MethodName.ChatSetMemberMode,
      new ChatMemberModeParams(chat.id, bob.id, chosen).toJson()));
    const open = await RunningModeTests.openAsync(host, chat);
    await RunningModeTests.answerAllAsync(host, chat, "no");
    await turn.endAsync();

    Assert.areEqual(isRefused, answer.hasErrors);
    Assert.areEqual(1, open.length);
    Assert.areEqual("", turn.taken.join("|"));
    Assert.areEqual("mode: no", turn.answers.join("|"));
  }

  @TestMethod
  public async asksThePersonAgainWhenAStricterModeIsChosenWhileAnAutomaticAnswerIsSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("first", true), RunningModeTests.ask("second", true)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 2);
    const saved = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();
    const update = host.approvals.updatePendingAsync.bind(host.approvals);
    const saving = mock.method(host.approvals, "updatePendingAsync", async (approval: Approval) => {
      const isSaved = await update(approval);
      saved.resolve();
      await held.promise;
      return isSaved;
    });

    const raising = RunningModeTests.chooseAsync(host, chat, bob, "all");
    await saved.promise;
    const lowering = RunningModeTests.chooseAsync(host, chat, bob, "ask");
    await host.until("the stricter mode", () => turn.taken.length === 2, host.runs());
    held.resolve();
    await Promise.all([raising, lowering]);
    await host.until("both requests", async () => (await RunningModeTests.openAsync(host, chat)).length === 2, host.runs());
    saving.mock.restore();
    const before = turn.answers.join("|");
    const status = (await RunningModeTests.replyAsync(host, chat)).status;
    await RunningModeTests.answerAllAsync(host, chat, "no");
    await turn.endAsync();

    Assert.areEqual("all|ask", turn.taken.join("|"));
    Assert.areEqual("", before);
    Assert.areEqual(MessageStatus.AwaitingApproval, status);
    Assert.areEqual("first: no|second: no", [...turn.answers].sort().join("|"));
  }

  @TestMethod
  @TestData("all", "ask", false)
  @TestData("ask", "all", true)
  public async followsTheLastOfTwoChoicesWhileTheProviderStillTakesTheFirst(first: string, second: string, isAllowed: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("first", true), RunningModeTests.ask("second", true)]);
    const holds = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()];
    turn.answer = () => holds[turn.taken.length - 1]?.promise ?? Promise.resolve(true);
    await RunningModeTests.startAsync(host, chat, bob, turn, 2);

    const choices = [RunningModeTests.chooseAsync(host, chat, bob, first)];
    await host.until("the first mode", () => turn.taken.length === 1, host.runs());
    choices.push(RunningModeTests.chooseAsync(host, chat, bob, second));
    await host.until("the second choice", async () => (await host.chats.listMembersAsync(new ChatIdParams(chat.id)))
      .some(t => t.teammateId === bob.id && t.mode === second));
    holds[0]?.resolve(true);
    await host.until("the second mode", () => turn.taken.length === 2, host.runs());
    const later = turn.askAsync(RunningModeTests.ask("third", true), new AbortController().signal);
    const between = turn.answers.length;
    holds[1]?.resolve(true);
    await Promise.all(choices);
    if (!isAllowed) {
      await host.until("every request", async () => (await RunningModeTests.openAsync(host, chat)).length === 3, host.runs());
      await RunningModeTests.answerAllAsync(host, chat, "no");
    }
    await later;
    await turn.endAsync();

    Assert.areEqual(`${first}|${second}`, turn.taken.join("|"));
    Assert.areEqual(0, between);
    Assert.areEqual(["first", "second", "third"].map(t => `${t}: ${isAllowed ? "yes" : "no"}`).join("|"), [...turn.answers].sort().join("|"));
  }

  @TestMethod
  public async allowsALaterRequestWithoutARowButNoneWhileTheReplyPlansAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, []);
    await RunningModeTests.startAsync(host, chat, bob, turn, 0);
    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    const signal = new AbortController().signal;

    await turn.askAsync(RunningModeTests.ask("working", true), signal);
    const rows = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    turn.listener.onPlanReturned?.();
    const planning = turn.askAsync(RunningModeTests.ask("planning", true), signal);
    await host.until("the request", async () => (await RunningModeTests.openAsync(host, chat)).length === 1, host.runs());
    await RunningModeTests.answerAllAsync(host, chat, "no");
    await planning;
    await turn.endAsync();

    Assert.areEqual(0, rows);
    Assert.areEqual("working: yes|planning: no", turn.answers.join("|"));
  }

  @TestMethod
  public async takesAStricterModeInTheRunningReplyAndLeavesItsOpenRequestToThePerson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);

    await RunningModeTests.chooseAsync(host, chat, bob, "ask");
    const open = await RunningModeTests.openAsync(host, chat);
    const running = await RunningModeTests.replyAsync(host, chat);
    const [waiting] = open;
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "yes"));
    await turn.endAsync();

    Assert.areEqual("ask", turn.taken.join("|"));
    Assert.areEqual("ask", running.provenance?.requested.mode);
    Assert.areEqual("mode: yes", turn.answers.join("|"));
    Assert.areEqual(MessageStatus.Completed, (await RunningModeTests.replyAsync(host, chat)).status);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async deniesAnOpenRequestInAReadingModeAndGoesOnOnlyWhereTheProviderTakesIt(takes: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    turn.answer = () => Promise.resolve(takes);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);

    await RunningModeTests.chooseAsync(host, chat, bob, "read");
    await host.until("the denial", async () => (await RunningModeTests.openAsync(host, chat)).length === 0, host.runs());
    await turn.endAsync();
    const ended = await RunningModeTests.replyAsync(host, chat);

    Assert.isFalse(turn.answers.includes("mode: yes"));
    Assert.areEqual(takes, ended.status === MessageStatus.Completed);
    Assert.areEqual(!takes, ended.details.some(t => t.text.startsWith(Resources.formatTurnStopped(""))));
  }

  @TestMethod
  @TestData("default")
  @TestData("settings")
  @TestData("other chat")
  @TestData("same mode")
  public async allowsNothingWhenTheModeChangesInAnotherWayThanByThePersonsChoiceInThisChat(way: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    const other = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(other.id, bob.id));

    if (way === "default")
      await RunningModeTests.succeedAsync(host, MethodName.TeammateUpdate, TeammateUpdateParams.of(bob.id, { mode: "all" }, bob.providerId).toJson());
    if (way === "settings")
      await RunningModeTests.succeedAsync(host, MethodName.ChatSetMemberSettings,
        new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", null, null)).toJson());
    if (way === "other chat")
      await RunningModeTests.chooseAsync(host, other, bob, "all");
    if (way === "same mode")
      await RunningModeTests.chooseAsync(host, chat, bob, "edit");
    const open = await RunningModeTests.openAsync(host, chat);
    const running = await RunningModeTests.replyAsync(host, chat);
    const [waiting] = open;
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "no"));
    await turn.endAsync();

    Assert.areEqual("", turn.taken.join("|"));
    Assert.areEqual("edit", running.provenance?.requested.mode);
    Assert.areEqual("mode: no", turn.answers.join("|"));
  }

  @TestMethod
  public async allowsNothingWhenAnAutomationSavedInALooserModeComesDueInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    const mode = new AutomationMode("fake", "all", Resources.handOffUnrestrictedLevel, null);

    const send = new AutomationSend(chat.id, bob.id, "Look at what is new", "Morning check", new SenderAutomation("a1", mode.kind, mode.id, mode.level), false);
    await Assert.throwsAsync(() => host.engine.sendAutomationAsync(send, new AbortController().signal, () => Promise.resolve()), ServiceException);
    const [waiting] = await RunningModeTests.openAsync(host, chat);
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "no"));
    await turn.endAsync();

    Assert.areEqual("", turn.taken.join("|"));
    Assert.areEqual("mode: no", turn.answers.join("|"));
    Assert.areEqual("edit", host.adapter.requests.map(t => t.requested.mode).join());
  }

  @TestMethod
  public async allowsNothingAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    turn.answer = () => Promise.resolve(false);
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    const [waiting] = await RunningModeTests.openAsync(host, chat);
    Assert.isDefined(waiting);

    await host.engine.shutdown();
    const restarted = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, host.log);
    await restarted.reconcileAsync();
    await restarted.waitForIdle();
    const after = await host.approvals.findAsync(waiting.id);

    Assert.isFalse(turn.answers.includes("mode: yes"));
    Assert.areEqual(ApprovalStatus.Cancelled, after?.status);
  }

  @TestMethod
  public async letsNoNewRequestBeDecidedByTheOldModeWhileTheNewOneIsBeingTaken(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, [RunningModeTests.ask("mode", true)]);
    const held = Promise.withResolvers<boolean>();
    turn.answer = () => held.promise;
    await RunningModeTests.startAsync(host, chat, bob, turn, 1);
    const [waiting] = await RunningModeTests.openAsync(host, chat);
    Assert.isDefined(waiting);

    const choosing = RunningModeTests.chooseAsync(host, chat, bob, "read");
    await host.until("the asked provider", () => turn.taken.length === 1, host.runs());
    const deciding = host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "yes"));
    held.resolve(true);
    await choosing;
    const decided = await deciding;
    await turn.endAsync();

    Assert.areEqual(ApprovalStatus.Denied, decided.status);
    Assert.areEqual("mode: no", turn.answers.join("|"));
  }

  @TestMethod
  public async keepsTheModeOfAReplyThatEndsWhileItsProviderTakesTheNewOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, []);
    const held = Promise.withResolvers<boolean>();
    turn.answer = () => held.promise;
    await RunningModeTests.startAsync(host, chat, bob, turn, 0);

    const choosing = RunningModeTests.chooseAsync(host, chat, bob, "all");
    await host.until("the asked provider", () => turn.taken.length === 1, host.runs());
    const ending = turn.endAsync();
    await host.until("the reply's end", async () => (await RunningModeTests.replyAsync(host, chat)).status === MessageStatus.Completed);
    held.resolve(true);
    await Promise.all([choosing, ending]);
    const ended = await RunningModeTests.replyAsync(host, chat);
    host.adapter.holdTurn = null;
    await RunningModeTests.sendAsync(host, chat, bob);
    await host.engine.waitForIdle();

    Assert.areEqual("edit", ended.provenance?.requested.mode);
    Assert.areEqual(MessageStatus.Completed, ended.status);
    Assert.areEqual("edit|all", host.adapter.requests.map(t => t.requested.mode).join("|"));
  }

  @TestMethod
  public async switchesNoReplyThatPlansFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    host.adapter.modeIds = ["edit", "ask", "read", "all", "plan"];
    host.adapter.readOnlyModes = ["read", "plan"];
    host.adapter.planMode = "plan";
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const turn = new SwitchableTurn(host, []);
    await RunningModeTests.startAsync(host, chat, bob, turn, 0);

    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    await turn.endAsync();

    Assert.areEqual("", turn.taken.join("|"));
  }

  @TestMethod
  public async allowsATeamRunToolsOpenRequestAndLaterOnesButKeepsTheKindThatAlwaysWaits(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions());
    const { chat, bob } = await RunningModeTests.arrangeAsync(host);
    const turn = new SwitchableTurn(host, []);
    await RunningModeTests.startAsync(host, chat, bob, turn, 0);
    const signal = new AbortController().signal;
    const usual = host.engine.askPermissionAsync("session-1", "notes", RunningModeTests.notes, signal);
    const always = host.engine.askPermissionAsync("session-1", "notes", RunningModeTests.outside, signal);
    await host.until("both requests", async () => (await RunningModeTests.openAsync(host, chat)).length === 2, host.runs());

    await RunningModeTests.chooseAsync(host, chat, bob, "all");
    const allowed = await usual;
    const open = await RunningModeTests.openAsync(host, chat);
    const later = await host.engine.askPermissionAsync("session-1", "notes", RunningModeTests.notes, signal);
    const [waiting] = open;
    Assert.isDefined(waiting);
    await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, "deny"));
    const denied = await always;
    await turn.endAsync();

    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
    Assert.areEqual(PermissionAnswer.AllowedOnce, later);
    Assert.areEqual("Delete the note Groceries", open.map(t => t.summary).join("|"));
    Assert.areEqual(PermissionAnswer.Denied, denied);
  }

  private static async arrangeAsync(host: CoreHost): Promise<{ chat: Chat; bob: Teammate }> {
    host.adapter.modeIds = ["edit", "ask", "read", "all"];
    host.adapter.editsUnaskedModes = ["edit"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.readOnlyModes = ["read"];
    host.adapter.unrestrictedModes = ["all"];
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "fake-small", "high", null,
      "edit"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    return { chat, bob };
  }

  private static async startAsync(host: CoreHost, chat: Chat, bob: Teammate, turn: SwitchableTurn, asks: number): Promise<void> {
    await RunningModeTests.sendAsync(host, chat, bob);
    await host.until("the running reply", async () => turn.isOpen && (await RunningModeTests.openAsync(host, chat)).length === asks, host.runs());
  }

  private static async sendAsync(host: CoreHost, chat: Chat, bob: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob run the tests", null, null, [], [bob.id]));
  }

  private static async chooseAsync(host: CoreHost, chat: Chat, bob: Teammate, mode: string): Promise<void> {
    await RunningModeTests.succeedAsync(host, MethodName.ChatSetMemberMode, new ChatMemberModeParams(chat.id, bob.id, mode).toJson());
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: Request["payload"]): Promise<void> {
    const answer = await host.dispatcher.dispatch(new Request(method, method, payload));
    Assert.isFalse(answer.hasErrors);
  }

  private static async openAsync(host: CoreHost, chat: Chat): Promise<readonly Approval[]> {
    return (await host.approvals.listAsync(new ChatIdParams(chat.id))).filter(t => t.status === ApprovalStatus.Pending);
  }

  private static async answerAllAsync(host: CoreHost, chat: Chat, answer: string): Promise<void> {
    for (const waiting of await RunningModeTests.openAsync(host, chat))
      await host.engine.decideAsync(new ApprovalDecideParams(waiting.id, answer));
  }

  private static async replyAsync(host: CoreHost, chat: Chat): Promise<Message> {
    const reply = (await host.messages.listAsync(new MessageListParams(chat.id, null))).find(t => !Object.isNull(t.teammateId));
    Assert.isDefined(reply);
    return reply;
  }

  private static ask(id: string, followsMode: boolean): ApprovalAsk {
    const allow = new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);
    const deny = new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
    return new ApprovalAsk(id, ApprovalKind.Command, "command", id, null, [allow, deny], false, null, followsMode);
  }
}
