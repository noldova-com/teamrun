/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { mkdirSync, realpathSync, symlinkSync, unlinkSync } from "node:fs";
import { join, relative } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { AccountLimits, LimitedAccount, PermissionAnswer, PermissionAsk, QuestionAsk, Resources, type SendAsk, SignInCheck, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import {
  type Approval,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalQuestion,
  ApprovalRefusal,
  ApprovalStatus,
  AttachmentInput,
  AuthStatus,
  ChatCreateParams,
  ChatMemberModeParams,
  ChatIdParams,
  ChatMemberParams,
  ChatResponder,
  ChatPlanFirstParams,
  ChatResponderParams,
  ErrorCode,
  EventName,
  Harness,
  MessageAuthor,
  MessageIdParams,
  MessageListParams,
  MethodName,
  ObservedSettings,
  MessageSendParams,
  MessageStatus,
  PermissionPayload,
  ProviderEnabledParams,
  ProjectOpenParams,
  ProviderIdParams,
  QuestionAnswer,
  QuestionOption,
  Request,
  RequestedSettings,
  SenderEnvironment,
  type Teammate,
  TeammateCreateParams,
  TeammateFallback,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingDelivery } from "../../fixtures/failing-delivery.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class PermissionAsksTests {
  private static readonly ask: PermissionAsk = new PermissionAsk("notes.deleteItem", "Delete the note Groceries",
    { module: "notes", subject: "item-1", risk: "High", details: [] }, false);
  private static readonly chatAsk: PermissionAsk = new PermissionAsk("computer-use.controlApp", "Control Notepad",
    { module: "computer-use", subject: "notepad", risk: "Medium", details: [] }, true);
  private static readonly lowAsk: PermissionAsk = new PermissionAsk("notes.addItem", "Add the note Groceries",
    { module: "notes", subject: null, risk: "Low", details: [] }, false);
  private static readonly ownedAsk: PermissionAsk = new PermissionAsk("terminal.run", "Run a command in a terminal",
    { module: "terminal", subject: "run-1", risk: "High", details: [] }, false, null, null, undefined, true, true);
  private static readonly sendAsk: PermissionAsk = new PermissionAsk("teamrun.sendMessage", "Send a message to the chat \"Bugs\"",
    { module: "teamrun", subject: "c2", risk: "Medium", details: [] }, false);

  @TestMethod
  public async asksThePersonOnTheReplyWhoseTurnOpenedTheSessionAndAllowsOnlyOnAllowOnce(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const signal = new AbortController().signal;

    const allowing = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    const awaiting = (await host.messages.findAsync(reply))?.status;
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    const allowed = await allowing;
    const denying = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, signal);
    await host.engine.decideAsync(new ApprovalDecideParams((await PermissionAsksTests.pendingAsync(host, chat.id)).id, "deny"));
    const denied = await denying;
    const running = (await host.messages.findAsync(reply))?.status;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(reply, asked.messageId);
    Assert.areEqual(ApprovalKind.Permission, asked.kind);
    Assert.areEqual("notes.deleteItem", asked.nativeKind);
    Assert.areEqual("Delete the note Groceries", asked.summary);
    Assert.areEqual(JSON.stringify({ module: "notes", subject: "item-1", risk: "High", details: [] }), JSON.stringify(asked.payload));
    Assert.areEqual("allowOnce,deny", asked.options.map(t => t.id).join(","));
    Assert.areEqual(MessageStatus.AwaitingApproval, awaiting);
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
    Assert.areEqual(PermissionAnswer.Denied, denied);
    Assert.areEqual(MessageStatus.Running, running);
  }

  @TestMethod
  public async showsAModulesTypedKeysWhileItsRequestWaitsAndHidesThemOnceItsAnswered(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const subject = createHash("sha256").update(JSON.stringify(["t1", "/work", "hunter2"])).digest("hex");
    const ask = new PermissionAsk("terminal.write", "Send keys to a terminal", { module: "terminal", subject, risk: "High",
      details: [{ label: "Terminal", kind: "Text", value: "Tools" }, { label: "Keys", kind: "Code", value: "hunter2" }],
      servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: "hunter2" } }, false);

    const allowing = host.engine.askPermissionAsync("session-1", "terminal", ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    const allowed = await allowing;
    const ended = await host.approvals.findAsync(asked.id);
    const feed = JSON.stringify(await host.context.database.changeFeed.readAfterAsync(0));
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(ask.payload), JSON.stringify(asked.payload));
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
    Assert.areEqual("Send keys to a terminal", ended?.summary);
    Assert.areEqual(JSON.stringify({ module: "terminal", subject: null, risk: "High",
      details: [{ label: "Terminal", kind: "Text", value: "Tools" }, { label: "Keys", kind: "Secret", value: null }],
      servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: "••••••••" } }), JSON.stringify(ended?.payload));
    for (const text of ["hunter2", subject])
      Assert.isFalse([JSON.stringify([decided.toJson(), ended?.toJson()]), feed].some(t => t.includes(text)));
  }

  @TestMethod
  public async offersAllowInThisChatForAnAskTheBaseRemembersForTheChatAndAllowsOnlyOnIt(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const signal = new AbortController().signal;

    const allowing = host.engine.askPermissionAsync("session-1", "computer-use", PermissionAsksTests.chatAsk, signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowInChat"));
    const allowed = await allowing;
    const denying = host.engine.askPermissionAsync("session-1", "computer-use", PermissionAsksTests.chatAsk, signal);
    await host.engine.decideAsync(new ApprovalDecideParams((await PermissionAsksTests.pendingAsync(host, chat.id)).id, "deny"));
    const denied = await denying;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowInChat|Allow in this chat|Approved|Session,deny|Deny|Denied|Once",
      asked.options.map(t => `${t.id}|${t.label}|${t.outcome}|${t.scope}`).join(","));
    Assert.areEqual(PermissionAnswer.AllowedAlways, allowed);
    Assert.areEqual(PermissionAnswer.Denied, denied);
  }

  @TestMethod
  public async offersTheModulesAllowAlwaysLabelBetweenAllowOnceAndDenyAndAnswersItAllowedAlways(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const ask = new PermissionAsk("browser.open", "Open docs.example.com", { module: "browser", subject: "docs.example.com", risk: "Medium", details: [] },
      false, "Allow this site for the project");

    const allowing = host.engine.askPermissionAsync("session-1", "browser", ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowAlways"));
    const allowed = await allowing;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowOnce|Allow once|Approved|Once,allowAlways|Allow this site for the project|Approved|Session,deny|Deny|Denied|Once",
      asked.options.map(t => `${t.id}|${t.label}|${t.outcome}|${t.scope}`).join(","));
    Assert.areEqual(PermissionAnswer.AllowedAlways, allowed);
  }

  @TestMethod
  public async offersOnlyTheModulesAllowAlwaysLabelAndDenyForAnAskWithoutAllowOnce(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const ask = new PermissionAsk("browser.navigate", "Open status.example.net", { module: "browser", subject: "status.example.net", risk: "Medium", details: [] },
      false, "Allow this site for the project", null, undefined, false);

    const allowing = host.engine.askPermissionAsync("session-1", "browser", ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowAlways"));
    const allowed = await allowing;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowAlways|Allow this site for the project|Approved|Session,deny|Deny|Denied|Once",
      asked.options.map(t => `${t.id}|${t.label}|${t.outcome}|${t.scope}`).join(","));
    Assert.areEqual(PermissionAnswer.AllowedAlways, allowed);
  }

  @TestMethod
  public async offersTheModulesTakeOverLabelAfterDenyAndAnswersItTakenOverAsADenial(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const ask = new PermissionAsk("browser.type", "Type into Password", { module: "browser", subject: "Password", risk: "High", details: [] },
      false, null, "I'll type it myself");

    const asking = host.engine.askPermissionAsync("session-1", "browser", ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "takeOver"));
    const answer = await asking;
    const decided = await host.approvals.findAsync(asked.id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowOnce|Allow once|Approved|Once,deny|Deny|Denied|Once,takeOver|I'll type it myself|Denied|Session",
      asked.options.map(t => `${t.id}|${t.label}|${t.outcome}|${t.scope}`).join(","));
    Assert.areEqual(PermissionAnswer.TakenOver, answer);
    Assert.areEqual(ApprovalStatus.Denied, decided?.status);
  }

  @TestMethod
  public async deniesARequestFromASessionNoRunningTurnOpenedAndLogsIt(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);

    const foreign = await host.engine.askPermissionAsync("session-9", "notes", PermissionAsksTests.ask, new AbortController().signal);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();
    const ended = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, new AbortController().signal);

    Assert.areEqual(PermissionAnswer.Denied, foreign);
    Assert.areEqual(PermissionAnswer.Denied, ended);
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(2, host.log.lines.filter(t => t === "A permission request for notes.deleteItem from notes came from no running turn, so TeamRun denied it.").length);
  }

  @TestMethod
  public async keepsTheExpiryWhenTheRequestEndsDuringInsertion(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const expiry = new AbortController();
    const insertAsync = host.approvals.insertAsync.bind(host.approvals);
    let id = String.empty;
    host.approvals.insertAsync = async (approval, transaction): Promise<void> => {
      await insertAsync(approval, transaction);
      id = approval.id;
      expiry.abort("Expired");
    };

    const answer = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, expiry.signal);
    const saved = await host.approvals.findAsync(id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(ApprovalStatus.Cancelled, saved?.status);
    Assert.areEqual(ApprovalRefusal.Expired, saved?.refusal);
  }

  @TestMethod
  @TestData(null, null)
  @TestData("Unknown", null)
  @TestData("Denied", null)
  @TestData("Expired", ApprovalRefusal.Expired)
  @TestData("Withdrawn", ApprovalRefusal.Withdrawn)
  public async recordsOnlyConfirmedReasonsWhenTheRequestEndsAndALateAnswerCountsForNothing(reason: string | null, expected: ApprovalRefusal | null): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const expiry = new AbortController();

    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, expiry.signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    expiry.abort(reason ?? undefined);
    const answer = await asking;
    const late = await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce")), ServiceException);
    const running = (await host.messages.findAsync(reply))?.status;
    const aborted = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, expiry.signal);
    const pending = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(expected, (await host.approvals.findAsync(asked.id))?.refusal);
    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(asked.id))?.status);
    Assert.areEqual(ErrorCode.Conflict, late.info.name);
    Assert.areEqual(MessageStatus.Running, running);
    Assert.areEqual(PermissionAnswer.Denied, aborted);
    Assert.areEqual(0, pending);
  }

  @TestMethod
  public async deniesARequestWhoseReplyStopsBeforeThePersonAnswers(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);

    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.cancelAsync(new MessageIdParams(reply));
    const answer = await asking;
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.Denied, answer);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(asked.id))?.status);
  }

  @TestMethod
  public async countsAReplyWaitingForThePersonsAnswerToAPermissionCardAsRunning(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);

    const allowing = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    const waiting = host.engine.activeRunCount;
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    await allowing;
    const answered = host.engine.activeRunCount;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(1, waiting);
    Assert.areEqual(1, answered);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async allowsARequestBelowHighRiskWithoutAskingInAModeThatAsksForNothingAndStillAsksAtHighRisk(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const signal = new AbortController().signal;

    const low = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    const unasked = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, signal);
    await host.engine.decideAsync(new ApprovalDecideParams((await PermissionAsksTests.pendingAsync(host, chat.id)).id, "deny"));
    const high = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, low);
    Assert.areEqual(0, unasked);
    Assert.areEqual(PermissionAnswer.Denied, high);
  }

  @TestMethod
  public async allowsAHighRiskRequestOnTheSessionsOwnResourceInsideItsFolderWithoutAskingInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");

    const owned = await host.engine.askPermissionAsync("session-1", "terminal", PermissionAsksTests.ownedAsk, new AbortController().signal);
    const cards = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, owned);
    Assert.areEqual(0, cards);
  }

  @TestMethod
  public async asksForAHighRiskRequestOnTheSessionsOwnResourceInsideItsFolderInAModeThatAsksAndSaysNoReason(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "ask");

    const asking = host.engine.askPermissionAsync("session-1", "terminal", PermissionAsksTests.ownedAsk, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    const allowed = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify({ module: "terminal", subject: "run-1", risk: "High", details: [] }), JSON.stringify(asked.payload));
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
  }

  @TestMethod
  public async saysWhyAModeThatAsksForNothingStillAsksAtHighRiskOffTheSessionsOwnResourceInsideItsFolder(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");

    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    const allowed = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify({ module: "notes", subject: "item-1", risk: "High", details: [{ label: "Why you're asked", kind: "Text",
      value: "The teammate's mode asks for nothing, but it covers High-risk actions only in the teammate's own terminals inside its chat's folder, and this one acts outside them." }] }),
    JSON.stringify(asked.payload));
    Assert.areEqual("allowOnce,deny", asked.options.map(t => t.id).join(","));
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
  }

  @TestMethod
  public async asksForAHighRequestThatNamesItselfABackgroundCommandInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.allowsCommands = false;
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const command = new PermissionAsk(Resources.commandStartAction, "Run a command in the background",
      { module: "notes", subject: chat.id, risk: "High", details: [] }, false);

    const asking = host.engine.askPermissionAsync("session-1", "notes", command, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
    const allowed = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify({ module: "notes", subject: chat.id, risk: "High",
      details: [{ label: "Why you're asked", kind: "Text", value: Resources.unrestrictedAskOutsideSession }] }),
    JSON.stringify(asked.payload));
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
  }

  @TestMethod
  public async asksBeforeASendInAModeThatAsks(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.allowsSends = false;
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "ask");

    const asking = host.engine.askPermissionAsync("session-1", "teamrun", PermissionAsksTests.sendAsk, new AbortController().signal);
    const card = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, "allowOnce"));
    const allowed = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("teamrun.sendMessage Send a message to the chat \"Bugs\"", `${card.nativeKind} ${card.summary}`);
    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
  }

  @TestMethod
  public async sendsWithoutAskingInAModeThatSkipsAsking(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");

    const allowed = await host.engine.askPermissionAsync("session-1", "teamrun", PermissionAsksTests.sendAsk, new AbortController().signal);
    const cards = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, allowed);
    Assert.areEqual(0, cards);
  }

  @TestMethod
  public async asksForARequestOnTheSessionsOwnResourceThatOffersTakeOverOrIsRememberedForTheChatOrOffersNoAllowOnceInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const payload = { module: "terminal", subject: "run-1", risk: "High", details: [] };
    const asks = [
      new PermissionAsk("terminal.run", "Run a command in a terminal", payload, false, null, "I'll type it myself", undefined, true, true),
      new PermissionAsk("terminal.run", "Run a command in a terminal", payload, true, null, null, undefined, true, true),
      new PermissionAsk("terminal.run", "Run a command in a terminal", payload, false, "Allow for this terminal", null, undefined, false, true)
    ];

    const reasons: (string | null)[] = [];
    const answers: PermissionAnswer[] = [];
    for (const ask of asks) {
      const asking = host.engine.askPermissionAsync("session-1", "terminal", ask, new AbortController().signal);
      const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
      reasons.push(PermissionAsksTests.reasonOf(asked.payload));
      await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "deny"));
      answers.push(await asking);
    }
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual([
      "The teammate's mode asks for nothing, but this request lets you take over from the teammate, so only you can answer it.",
      "The teammate's mode asks for nothing, but this answer would stay for the whole chat, so only you can give it.",
      "The teammate's mode asks for nothing, but this answer would outlast this one call, so only you can give it."
    ].join("|"), reasons.join("|"));
    Assert.areEqual("Denied,Denied,Denied", answers.join(","));
  }

  @TestMethod
  public async allowsARequestBelowHighRiskThatOffersTakeOverWithoutAskingInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const payload = { module: "terminal", subject: "write-1", risk: "Medium", details: [] };
    const ask = new PermissionAsk("terminal.write", "Type into a terminal", payload, false, null, "I'll type it myself", undefined, true, false);

    const answer = await host.engine.askPermissionAsync("session-1", "terminal", ask, new AbortController().signal);
    const unasked = (await host.approvals.listAsync(new ChatIdParams(chat.id))).length;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, answer);
    Assert.areEqual(0, unasked);
  }

  @TestMethod
  public async asksThePersonForAnAskWithoutAllowOnceEvenInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const ask = new PermissionAsk("browser.navigate", "Open status.example.net", { module: "browser", subject: "status.example.net", risk: "Medium", details: [] },
      false, "Allow this site for the workspace", null, undefined, false);

    const allowing = host.engine.askPermissionAsync("session-1", "browser", ask, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowAlways"));
    const allowed = await allowing;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowAlways,deny", asked.options.map(t => t.id).join(","));
    Assert.areEqual("The teammate's mode asks for nothing, but this answer would outlast this one call, so only you can give it.",
      PermissionAsksTests.reasonOf(asked.payload));
    Assert.areEqual(PermissionAnswer.AllowedAlways, allowed);
  }

  @TestMethod
  public async asksThePersonForAnAskTheBaseRemembersForTheChatEvenInAModeThatAsksForNothing(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");

    const asking = host.engine.askPermissionAsync("session-1", "computer-use", PermissionAsksTests.chatAsk, new AbortController().signal);
    const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
    await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "deny"));
    const answer = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("allowInChat,deny", asked.options.map(t => t.id).join(","));
    Assert.areEqual("The teammate's mode asks for nothing, but this answer would stay for the whole chat, so only you can give it.",
      PermissionAsksTests.reasonOf(asked.payload));
    Assert.areEqual(PermissionAnswer.Denied, answer);
  }

  @TestMethod
  public async deniesTheNextRequestWithoutACardAndStopsTheReplyOnceTheChatLowersItsTeammatesModeMidTurn(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "bypass"));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada tidy the notes", null, null, [], [ada.id]));
    await host.adapter.requested(1);
    const signal = new AbortController().signal;

    const before = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "ask"));
    const after = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    const reply = sent.replies[0];
    Assert.isDefined(reply);
    await host.engine.waitForIdle();
    const stopped = (await host.messages.findAsync(reply.id))?.status;

    Assert.areEqual("bypass", host.adapter.requests[0]?.requested.mode);
    Assert.areEqual(PermissionAnswer.AllowedOnce, before);
    Assert.areEqual(PermissionAnswer.Denied, after);
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(MessageStatus.Cancelled, stopped);
  }

  @TestMethod
  public async asksTheNextRequestOnceTheChatsOwnSettingsSwitchToAModeThatAsksMidTurnAndNotForAnotherProviderKind(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const other = new FakeProviderAdapter("other");
    other.modeIds = ["ask", "bypass"];
    other.unrestrictedModes = ["bypass"];
    host.registry.register(other);
    const chat = await host.createChatAsync();
    const choose = (kind: string, mode: string): Promise<void> =>
      PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(null, new RequestedSettings(kind, null, null, null, mode)));
    await choose("fake", "bypass");
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const signal = new AbortController().signal;

    const before = await host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    await choose("other", "ask");
    const otherKind = await PermissionAsksTests.askDenyingAsync(host, chat.id, "session-1");
    await choose("fake", "ask");
    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    await host.engine.decideAsync(new ApprovalDecideParams((await PermissionAsksTests.pendingAsync(host, chat.id)).id, "deny"));
    const after = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual("bypass", host.adapter.requests[0]?.requested.mode);
    Assert.areEqual(PermissionAnswer.AllowedOnce, before);
    Assert.areEqual(PermissionAnswer.AllowedOnce, otherKind);
    Assert.areEqual(PermissionAnswer.Denied, after);
  }

  @TestMethod
  public async keepsAskingWhenATeammateIsChosenAfterTheChatsOwnSettingsSwitchToAModeThatAsksMidTurn(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const choose = (mode: string): Promise<void> =>
      PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, mode)));
    await choose("bypass");
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");
    const signal = new AbortController().signal;

    await choose("ask");
    await PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(ada.id));
    const asking = host.engine.askPermissionAsync("session-1", "notes", PermissionAsksTests.lowAsk, signal);
    const pending = await PermissionAsksTests.pendingAsync(host, chat.id);
    if (!Object.isUndefined(pending))
      await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "deny"));
    const answer = await asking;
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(ada.id, (await host.chats.findAsync(chat.id))?.responder?.teammateId);
    Assert.isNotNull(pending ?? null);
    Assert.areEqual(PermissionAnswer.Denied, answer);
  }

  @TestMethod
  public async asksInAWakeOfATurnWhoseChatsOwnSettingsSwitchedToAModeThatAsksBeforeATeammateWasChosen(): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, tools);
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const choose = (mode: string): Promise<void> =>
      PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, mode)));
    const turn = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => turn.promise;
    await choose("bypass");
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Watch it", null, null),
      new RequestedSettings("fake", null, null, null, "bypass"), (await host.providerOfAsync()).id));
    await host.adapter.requested(1);

    await choose("ask");
    await PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(ada.id));
    turn.resolve();
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    await host.until("the wake tools", () => tools.opened.length === 2);
    const session = tools.opened[1];
    Assert.isDefined(session);
    const answer = await PermissionAsksTests.askDenyingAsync(host, chat.id, session.id);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("session-2", session.id);
    Assert.areEqual(PermissionAnswer.Denied, answer);
  }

  @TestMethod
  public async letsATeammateRunInItsOwnModeWhileTheChatsOwnSettingsKeepAModeThatAsks(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "bypass"));
    await PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, "ask")));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada tidy the notes", null, null, [], [ada.id]));
    await host.adapter.requested(1);
    const reply = sent.replies[0];
    Assert.isDefined(reply);

    const answer = await PermissionAsksTests.askDenyingAsync(host, chat.id, "session-1");
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(ada.id, reply.teammateId);
    Assert.areEqual("bypass", host.adapter.requests[0]?.requested.mode);
    Assert.areEqual(PermissionAnswer.AllowedOnce, answer);
  }

  @TestMethod
  public async followsTheModeATurnStartedInOnceTheModesKeptForItsChatAreForgotten(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const choose = (mode: string): Promise<void> =>
      PermissionAsksTests.chooseAsync(host, chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, mode)));
    await choose("bypass");
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, "bypass");

    await choose("ask");
    await host.engine.forgetAsync([chat.id]);
    const answer = await PermissionAsksTests.askDenyingAsync(host, chat.id, "session-1");
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(PermissionAnswer.AllowedOnce, answer);
  }

  @TestMethod
  public async asksBelowHighRiskInTheModeChosenOrTheDefaultWhenTheyAskForSomething(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const answers: PermissionAnswer[] = [];
    const asked = new Set<string>();
    for (const mode of ["ask", null]) {
      const reply = await PermissionAsksTests.startTurnAsync(host, chat.id, mode);
      const session = host.adapter.requests.at(-1)?.resumeNativeSessionId ?? `session-${host.adapter.requests.length}`;
      const asking = host.engine.askPermissionAsync(session, "notes", PermissionAsksTests.lowAsk, new AbortController().signal);
      const approval = (await PermissionAsksTests.pendingAsync(host, chat.id)).id;
      asked.add(approval);
      await host.engine.decideAsync(new ApprovalDecideParams(approval, "allowOnce"));
      answers.push(await asking);
      await host.engine.cancelAsync(new MessageIdParams(reply));
      await host.engine.waitForIdle();
    }

    Assert.areEqual("AllowedOnce,AllowedOnce", answers.join(","));
    Assert.areEqual(2, asked.size);
  }

  @TestMethod
  public async keepsTheServedCallThatAskedOnItsPendingApprovalAndNoneOnAnAskThatNamesNone(): Promise<void> {
    await using host = await PermissionAsksTests.hostAsync();
    const chat = await host.createChatAsync();
    const reply = await PermissionAsksTests.startTurnAsync(host, chat.id);
    const payloads = [
      { module: "browser", subject: chat.id, risk: "Medium", details: [], servedTool: "browser_click", servedInput: { ref: "e5", element: "Choose Team" } },
      { module: "browser", subject: chat.id, risk: "Medium", details: [], servedTool: "browser_click", servedInput: { ref: "e7", element: "Cancel" } },
      { module: "browser", subject: chat.id, risk: "Medium", details: [] }
    ];

    const pending: unknown[] = [];
    for (const payload of payloads) {
      const asking = host.engine.askPermissionAsync("session-1", "browser", new PermissionAsk("browser.click", "Click", payload, false), new AbortController().signal);
      const asked = await PermissionAsksTests.pendingAsync(host, chat.id);
      pending.push(asked.payload);
      await host.engine.decideAsync(new ApprovalDecideParams(asked.id, "allowOnce"));
      await asking;
    }
    await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(payloads), JSON.stringify(pending));
  }

  @TestMethod
  public async asksThroughTheSendingTurnBeforeATokenSendInAModeThatAsksNamingTheChatWhoItStartsAndTheTextThenSendsOnceAllowed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Bugs");
    const [bob] = await PermissionAsksTests.teamAsync(host, "Bob");
    Assert.isDefined(bob);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);

    const sending = host.engine.sendAsync(PermissionAsksTests.from(host, second.id, "@Bob what changed?", [bob]));
    const card = await PermissionAsksTests.pendingAsync(host, first.id);
    const before = await PermissionAsksTests.chatAsync(host, second.id);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const sent = await sending;
    await PermissionAsksTests.endAsync(host, turn, ...sent.replies.map(t => t.id));

    Assert.areEqual(JSON.stringify(["teamrun.sendMessage", "Send a message to the chat \"Bugs\"", { module: "teamrun", subject: second.id, risk: "Medium",
      details: [{ label: "Chat", kind: "Text", value: "Bugs" }, { label: "Starts", kind: "Text", value: "Bob" },
        { label: "Runs on", kind: "Text", value: "Bob: Bob · Fake provider, its default mode" },
        { label: "Folder", kind: "Code", value: realpathSync.native(project.rootPath) },
        { label: "Message", kind: "AgentText", value: "@Bob what changed?" }] }, ["allowOnce", "deny"]]),
    JSON.stringify([card.nativeKind, card.summary, card.payload, card.options.map(t => t.id)]));
    Assert.areEqual(0, before.length);
    Assert.areEqual(bob.id, sent.replies.map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async goesOnToTheReplysOwnAskOfASendThePersonAllowsAfterItsChatWasStoppedWhileItWaited(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [bob] = await PermissionAsksTests.teamAsync(host, "Bob");
    Assert.isDefined(bob);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const sending = host.engine.sendAsync(PermissionAsksTests.from(host, second.id, "@Bob what changed?", [bob]));
    const card = await PermissionAsksTests.pendingAsync(host, first.id);

    const nothing = await Assert.throwsAsync(() => host.engine.cancelChatAsync(new ChatIdParams(second.id)), ServiceException);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const [reply] = (await sending).replies;
    Assert.isDefined(reply);
    const asked = await PermissionAsksTests.pendingAsync(host, second.id);
    const status = (await host.messages.findAsync(reply.id))?.status;
    await PermissionAsksTests.endAsync(host, turn, reply.id);

    Assert.areEqual(ErrorCode.Conflict, nothing.info.name);
    Assert.areEqual(reply.id, asked.messageId);
    Assert.areEqual(MessageStatus.AwaitingApproval, status);
  }

  @TestMethod
  public async sendsNothingWhenThePersonDeniesTheSendOrItsWaitEndsByTheRequestOrTheSendingTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [bob] = await PermissionAsksTests.teamAsync(host, "Bob");
    Assert.isDefined(bob);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "@Bob what changed?", [bob]);
    const request = new AbortController();

    const denying = host.engine.sendAsync(params);
    await host.engine.decideAsync(new ApprovalDecideParams((await PermissionAsksTests.pendingAsync(host, first.id)).id, Resources.denyOptionId));
    const denied = await Assert.throwsAsync(() => denying, ServiceException);
    const withdrawing = host.engine.sendAsync(params, request.signal);
    const withdrawnCard = await PermissionAsksTests.pendingAsync(host, first.id);
    request.abort();
    const withdrawn = await Assert.throwsAsync(() => withdrawing, ServiceException);
    const ending = host.engine.sendAsync(params);
    const endedCard = await PermissionAsksTests.pendingAsync(host, first.id);
    await PermissionAsksTests.endAsync(host, turn);
    const ended = await Assert.throwsAsync(() => ending, ServiceException);

    Assert.areEqual(JSON.stringify(Array(3).fill([ErrorCode.Unauthorized, Resources.sendNotAllowed])),
      JSON.stringify([denied, withdrawn, ended].map(t => [t.info.name, t.info.message])));
    Assert.areEqual(ApprovalRefusal.Withdrawn, (await host.approvals.findAsync(withdrawnCard.id))?.refusal);
    Assert.areEqual(ApprovalRefusal.Stopped, (await host.approvals.findAsync(endedCard.id))?.refusal);
    const statuses = await Promise.all([withdrawnCard, endedCard].map(async t => (await host.approvals.findAsync(t.id))?.status === ApprovalStatus.Pending));
    Assert.areEqual(JSON.stringify([false, false]), JSON.stringify(statuses));
    Assert.areEqual(0, (await PermissionAsksTests.chatAsync(host, second.id)).length);
  }

  @TestMethod
  public async sendsWithoutAnAskWhenTheSendingTurnsModeIsUnrestricted(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions());
    host.allowsSends = false;
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [bob] = await PermissionAsksTests.teamAsync(host, "Bob");
    Assert.isDefined(bob);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id, "bypass");

    const sent = await host.engine.sendAsync(PermissionAsksTests.from(host, second.id, "@Bob what changed?", [bob]));
    const cards = (await host.approvals.listAsync(new ChatIdParams(first.id))).length;
    await PermissionAsksTests.endAsync(host, turn, ...sent.replies.map(t => t.id));

    Assert.areEqual(0, cards);
    Assert.areEqual(bob.id, sent.replies.map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async describesWhoATokenSendStartsAsTheSendPicksItWithoutSendingOrAsking(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const third = await host.createChatAsync(project, "Docs");
    const fourth = await host.createChatAsync(project, "Notes");
    const [bob, carol] = await PermissionAsksTests.teamAsync(host, "Bob", "Carol");
    Assert.isDefined(bob);
    Assert.isDefined(carol);
    const [off] = await PermissionAsksTests.teamAsync(host, "Off");
    Assert.isDefined(off);
    const [gone] = await PermissionAsksTests.teamAsync(host, "Gone");
    Assert.isDefined(gone);
    const [out] = await PermissionAsksTests.teamAsync(host, "Out");
    Assert.isDefined(out);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.providerId, false));
    await host.providers.deleteAsync(new ProviderIdParams(gone.providerId));
    const usual = host.adapter.signInCheck;
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    await host.providers.checkAsync(new ProviderIdParams(out.providerId));
    host.adapter.signInCheck = usual;
    const helper = await host.answeredByAsync(third.id, new RequestedSettings("fake", null, null), null);
    await host.chats.addMemberAsync(new ChatMemberParams(fourth.id, carol.id));
    await host.chats.setResponderAsync(new ChatResponderParams(fourth.id, new ChatResponder(carol.id, null, null)));
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const cases: readonly [string, string, readonly Teammate[]][] = [[second.id, "@Bob look", [bob]], [second.id, "@Bob and @Carol look", [bob, carol]],
      [second.id, "@Bob, @Off, @Gone and @Out look", [bob, off, gone, out]], [second.id, "@Off look", [off]], [second.id, "Look", []],
      [third.id, "Look", []], [first.id, "Look", []], [fourth.id, "Look", []], ["missing", "Look", []]];

    const described: (SendAsk | null)[] = [];
    for (const [chat, text, mentioned] of cases)
      described.push(await host.engine.describeSendAsync(PermissionAsksTests.from(host, chat, text, mentioned)));
    const messages = await Promise.all([first.id, second.id, third.id, fourth.id].map(async t => (await PermissionAsksTests.chatAsync(host, t)).length));
    const cards = (await host.approvals.listAsync(new ChatIdParams(first.id))).length;
    await PermissionAsksTests.endAsync(host, turn);

    const none = "No reply: the message only joins the chat";
    Assert.areEqual(JSON.stringify(["Bob", "Bob, Carol", "Bob", none, none, helper.name, none, "Carol", null]),
      JSON.stringify(described.map(t => t?.starts ?? null)));
    Assert.areEqual(JSON.stringify([second.id, "Bugs", "Send a message to the chat \"Bugs\""]),
      JSON.stringify([described[0]?.chatId, described[0]?.chatTitle, described[0]?.title]));
    Assert.areEqual(JSON.stringify([2, 0, 0, 0, 0]), JSON.stringify([...messages, cards]));
  }

  @TestMethod
  public async describesATokenSendPastTheHandOffLimitAsStartingNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 0);
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [bob] = await PermissionAsksTests.teamAsync(host, "Bob");
    Assert.isDefined(bob);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);

    const described = await host.engine.describeSendAsync(PermissionAsksTests.from(host, second.id, "@Bob look", [bob]));
    const sending = host.engine.sendAsync(PermissionAsksTests.from(host, second.id, "@Bob look", [bob]));
    const card = await PermissionAsksTests.pendingAsync(host, first.id);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const sent = await sending;
    await PermissionAsksTests.endAsync(host, turn);

    Assert.areEqual("No reply: the chain has reached its hand-off limit", described?.starts);
    Assert.areEqual(described?.starts, Listed.at(JsonReader.fromValue(card.payload).readObjectArray("details"), 1).readString("value"));
    Assert.areEqual(0, sent.replies.length);
  }

  @TestMethod
  public async asksAgainForASendWhoseStartsChangedBeforeTheAllowAndSendsAnAllowedOneOnlyWhileItsBindingHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [carol] = await PermissionAsksTests.teamAsync(host, "Carol");
    Assert.isDefined(carol);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "Look", []);

    const sending = host.engine.sendAsync(params);
    const card = await PermissionAsksTests.pendingAsync(host, first.id);
    const before = (await host.engine.describeSendAsync(params))?.binding ?? null;
    await host.chats.addMemberAsync(new ChatMemberParams(second.id, carol.id));
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(carol.id, null, null)));
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const again = await PermissionAsksTests.pendingAsync(host, first.id);
    const shown = await Assert.throwsAsync(() => host.engine.sendAllowedAsync(params, before), ServiceException);
    const unasked = await Assert.throwsAsync(() => host.engine.sendAllowedAsync(params, null), ServiceException);
    const messages = (await PermissionAsksTests.chatAsync(host, second.id)).length;
    await host.engine.decideAsync(new ApprovalDecideParams(again.id, Resources.allowOnceOptionId));
    const sent = await sending;
    const cards = PermissionAsksTests.cards(host);
    await PermissionAsksTests.endAsync(host, turn, ...sent.replies.map(t => t.id));

    Assert.areEqual(JSON.stringify(Array(2).fill([ErrorCode.Conflict, Resources.sendChangedBeforeAllowed])),
      JSON.stringify([shown, unasked].map(t => [t.info.name, t.info.message])));
    Assert.areEqual(JSON.stringify([Resources.sendStartsNoOne, "Carol"]), JSON.stringify([card, again].map(t => PermissionAsksTests.detailOf(t, "Starts"))));
    Assert.areEqual(0, messages);
    Assert.areEqual(carol.id, sent.replies.map(t => t.teammateId).join(","));
    Assert.areEqual(2, cards);
  }

  @TestMethod
  public async asksAgainForASendWhoseResponderMovedToAnotherProviderBeforeTheAllowThoughItStartsTheSameTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [carol] = await PermissionAsksTests.teamAsync(host, "Carol");
    Assert.isDefined(carol);
    await host.chats.addMemberAsync(new ChatMemberParams(second.id, carol.id));
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(carol.id, null, null)));
    const other = await host.createProviderAsync();
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "Look", []);

    const sending = host.engine.sendAsync(params);
    const card = await PermissionAsksTests.pendingAsync(host, first.id);
    const before = await host.engine.describeSendAsync(params);
    await host.teammates.updateAsync(new TeammateUpdateParams(carol.id, carol.name, carol.role, other.id, Harness.Provider, null, null));
    const after = await host.engine.describeSendAsync(params);
    await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    const again = await PermissionAsksTests.pendingAsync(host, first.id);
    await host.engine.decideAsync(new ApprovalDecideParams(again.id, Resources.denyOptionId));
    const denied = await Assert.throwsAsync(() => sending, ServiceException);
    await PermissionAsksTests.endAsync(host, turn);

    Assert.areEqual(JSON.stringify(["Carol", "Carol"]), JSON.stringify([before?.starts, after?.starts]));
    Assert.areNotEqual(before?.binding, after?.binding);
    Assert.areEqual(JSON.stringify(["Carol: Carol · Fake provider, its default mode", "Carol: Work · Fake provider, its default mode"]),
      JSON.stringify([card, again].map(t => PermissionAsksTests.detailOf(t, "Runs on"))));
    Assert.areEqual(JSON.stringify([ErrorCode.Unauthorized, Resources.sendNotAllowed]), JSON.stringify([denied.info.name, denied.info.message]));
    Assert.areEqual(0, (await PermissionAsksTests.chatAsync(host, second.id)).length);
  }

  @TestMethod
  public async stopsAskingForASendWhoseDefaultTeammatesPlanFirstKeepsChangingBeforeEachAllowAndSendsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.allowsSends = false;
    host.adapter.planMode = "plan";
    host.adapter.modeIds = ["ask", "plan"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    await host.answeredByAsync(second.id, new RequestedSettings("fake", null, null, null, "auto"), (await host.providerOfAsync()).id);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "Look", []);

    const sending = host.engine.sendAsync(params);
    const shown: (string | null)[] = [];
    for (let round = 0; round < Resources.sendAskRounds; round++) {
      const card = await PermissionAsksTests.pendingAsync(host, first.id);
      shown.push(PermissionAsksTests.detailOf(card, "Runs on"));
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(second.id, round % 2 === 0));
      await host.engine.decideAsync(new ApprovalDecideParams(card.id, Resources.allowOnceOptionId));
    }
    const stale = await Assert.throwsAsync(() => sending, ServiceException);
    const cards = PermissionAsksTests.cards(host);
    await PermissionAsksTests.endAsync(host, turn);

    const plain = "The chat's default teammate: fake · Fake provider, auto";
    Assert.areEqual(JSON.stringify([plain, `${plain}, Plan first`, plain]), JSON.stringify(shown));
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, Resources.sendChangedBeforeAllowed]), JSON.stringify([stale.info.name, stale.info.message]));
    Assert.areEqual(Resources.sendAskRounds, cards);
    Assert.areEqual(0, (await PermissionAsksTests.chatAsync(host, second.id)).length);
  }

  @TestMethod
  public async refusesAnAllowedSendWhoseResponderSwitchesAfterItsLastPlanAndBeforeItIsStoredAndStoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const [bob, carol] = await PermissionAsksTests.teamAsync(host, "Bob", "Carol");
    Assert.isDefined(bob);
    Assert.isDefined(carol);
    for (const teammate of [bob, carol])
      await host.chats.addMemberAsync(new ChatMemberParams(second.id, teammate.id));
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(bob.id, null, null)));
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "Look", []);
    const binding = (await host.engine.describeSendAsync(params))?.binding ?? null;
    const save = host.attachments.save.bind(host.attachments);
    let switched: Promise<unknown> | null = null;
    host.attachments.save = inputs => {
      switched ??= host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(carol.id, null, null)));
      return save(inputs);
    };

    const stale = await Assert.throwsAsync(() => host.engine.sendAllowedAsync(params, binding), ServiceException);
    await switched;
    const messages = (await PermissionAsksTests.chatAsync(host, second.id)).length;
    await PermissionAsksTests.endAsync(host, turn);

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, Resources.sendChangedBeforeAllowed]), JSON.stringify([stale.info.name, stale.info.message]));
    Assert.areEqual(0, messages);
  }

  @TestMethod
  public async namesTheAccountASustainedResponderStartsOnAsTheFallbackItsTurnWouldTakeWhileItsOwnIsOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask"];
    host.adapter.modeNames = new Map([["ask", "Ask before edits"]]);
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const chats = [await host.createChatAsync(project, "A"), await host.createChatAsync(project, "B"), await host.createChatAsync(project, "C"),
      await host.createChatAsync(project, "D")];
    const work = await host.createProviderAsync("fake", "Work");
    const spare = await host.createProviderAsync("fake", "Spare");
    const other = await host.createProviderAsync("fake", "Other");
    const created = await host.teammates.createAsync(new TeammateCreateParams("Carol", "Reviews", work.id, Harness.Provider, null, null));
    const carol = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id,
      { sustain: true, fallbacks: [new TeammateFallback(spare.id, null, null), new TeammateFallback(other.id, null, null)] }));
    const members = chats.slice(1).map(t => new ChatMemberParams(t.id, carol.id));
    for (const member of members)
      await host.chats.addMemberAsync(member);
    await host.chats.setMemberSessionAsync(Listed.at(members, 1), "session-c", false, other.id);
    await host.chats.setMemberSessionAsync(Listed.at(members, 2), "session-d", false, null);
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);
    const describe = async (chatId: string): Promise<SendAsk | null> => host.engine.describeSendAsync(PermissionAsksTests.from(host, chatId, "@Carol look", [carol]));

    const own = await describe(Listed.at(chats, 0).id);
    await new AccountLimits(host.context).recordAsync(new LimitedAccount(work.id), new Date(host.timer.now()).toISOString(), new Date(host.timer.now() + 3_600_000).toISOString());
    const described: (SendAsk | null)[] = [];
    for (const chat of chats)
      described.push(await describe(chat.id));
    await PermissionAsksTests.endAsync(host, turn);

    Assert.areEqual(JSON.stringify(["Carol: Work · Fake provider, Ask before edits", "Carol: Spare · Fake provider, Ask before edits",
      "Carol: Spare · Fake provider, Ask before edits", "Carol: Other · Fake provider, Ask before edits", "Carol: Spare · Fake provider, Ask before edits"]),
      JSON.stringify([own, ...described].map(t => t?.responders ?? null)));
    Assert.areNotEqual(own?.binding, described[0]?.binding);
  }

  @TestMethod
  public async showsAndBindsASendsFolderWhereItsLinksLeadAndTheFolderAChatWithoutOneWouldGet(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const here = join(host.directory.path, "here");
    const there = join(host.directory.path, "there");
    const link = join(host.directory.path, "linked");
    mkdirSync(here);
    mkdirSync(there);
    symlinkSync(here, link, "junction");
    const linked = await host.chats.createAsync(new ChatCreateParams((await host.projects.openAsync(new ProjectOpenParams(link))).id, "Linked"));
    const loose = await host.chats.createAsync(new ChatCreateParams(null, "Loose"));
    await PermissionAsksTests.startTurnAsync(host, first.id);
    const describe = async (chatId: string): Promise<SendAsk | null> => host.engine.describeSendAsync(PermissionAsksTests.from(host, chatId, "Look", []));

    const before = await describe(linked.id);
    unlinkSync(link);
    symlinkSync(there, link, "junction");
    const after = await describe(linked.id);
    const unmade = await describe(loose.id);

    Assert.areEqual(JSON.stringify([realpathSync.native(here), realpathSync.native(there)]), JSON.stringify([before?.folder, after?.folder]));
    Assert.areNotEqual(before?.binding, after?.binding);
    Assert.areEqual(join(realpathSync.native(host.directory.path), relative(host.directory.path, host.context.chatFolders.pathOf(loose.id))), unmade?.folder);
  }

  @TestMethod
  public async namesTheDefaultTeammatesProviderByItsKindAloneWhenItHasNoneOfItsOwnOrIsLabelledAsItsKindAndBindsItsAccount(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    await PermissionAsksTests.startTurnAsync(host, first.id);
    const token = PermissionAsksTests.from(host, second.id, "Look", []).senderToken;
    const describe = async (providerId: string | null): Promise<SendAsk | null> => host.engine.describeSendAsync(
      await host.askAsync(new MessageSendParams(second.id, "Look", null, null, [], [], null, token), new RequestedSettings("fake", null, null), providerId));

    const unnamed = await describe(null);
    const named = await host.createProviderAsync("fake", "Fake provider");
    const labelled = await describe(named.id);
    await host.providers.checkAsync(new ProviderIdParams(named.id));
    const signedIn = await describe(named.id);

    Assert.areEqual(JSON.stringify(Array.from({ length: 3 }, () => "The chat's default teammate: Fake provider, its default mode")),
      JSON.stringify([unnamed?.responders, labelled?.responders, signedIn?.responders]));
    Assert.areEqual(3, new Set([unnamed?.binding, labelled?.binding, signedIn?.binding]).size);
  }

  @TestMethod
  public async bindsASendToItsTextAndToItsAttachmentsOnlyWhenItHasSome(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    await PermissionAsksTests.startTurnAsync(host, first.id);
    const params = PermissionAsksTests.from(host, second.id, "Look", []);
    const describe = async (text: string, attachments: readonly AttachmentInput[]): Promise<string | undefined> =>
      (await host.engine.describeSendAsync(new MessageSendParams(params.chatId, text, null, null, attachments, [], null, params.senderToken)))?.binding;
    const image = new AttachmentInput("a.png", "image/png", "aGk=", null, null);

    const bindings = [await describe("Look", []), await describe("Look", []), await describe("Look again", []), await describe("Look", [image]),
      await describe("Look", [new AttachmentInput("b.png", "image/png", "aGk=", null, null)])];

    Assert.areEqual(bindings[0], bindings[1]);
    Assert.areEqual(5 - 1, new Set(bindings).size);
  }

  @TestMethod
  public async asksForASendFromAProvidersOwnWakeOnceItsQueuedReplyStartsAndSendsNothingForOneWhoseRequestEndsFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const [alice, bob, carol] = await PermissionAsksTests.teamAsync(host, "Alice", "Bob", "Carol");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    Assert.isDefined(carol);
    const held = Promise.withResolvers<void>();
    const bobs: { listener: typeof host.adapter.lastListener } = { listener: null };
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length === 2)
        bobs.listener = host.adapter.lastListener;
    };
    host.adapter.holdTurn = async request => {
      if (request === host.adapter.requests[0])
        await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob @Carol start", null, null, [], [bob.id, carol.id], null,
          SenderEnvironment.read(request.environment)));
      else if (request === host.adapter.requests[2])
        await held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask them", null, null, [], [alice.id]));
    await host.adapter.requested(3);
    const listener = bobs.listener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("task-1", "npm run dev"));
    Assert.isNotNull(wake);
    const params = new MessageSendParams(first.id, "The server is up", null, null, [], [], null, SenderEnvironment.read(wake.environment));
    const stopping = new AbortController();

    const waiting = host.engine.sendAsync(params);
    const leaving = host.engine.sendAsync(params, stopping.signal);
    const late = await Assert.throwsAsync(() => host.engine.sendAsync(params, AbortSignal.abort()), ServiceException);
    stopping.abort();
    const left = await Assert.throwsAsync(() => leaving, ServiceException);
    const before = PermissionAsksTests.cards(host);
    held.resolve();
    const sent = await waiting;
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(Array(2).fill([ErrorCode.Unauthorized, Resources.sendNotAllowed])),
      JSON.stringify([late, left].map(t => [t.info.name, t.info.message])));
    Assert.areEqual(JSON.stringify([1, 2]), JSON.stringify([before, PermissionAsksTests.cards(host)]));
    Assert.areEqual(bob.id, (await host.messages.findAsync(sent.sent.id))?.sender?.teammateId);
  }

  @TestMethod
  public async letsAFailureThatIsntTheServicesOwnThroughWhenItDescribesASend(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => {
      throw new Error("The settings can't be read.");
    });
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project, "Bugs");
    const turn = await PermissionAsksTests.startTurnAsync(host, first.id);

    const failure = await Assert.throwsAsync(() => host.engine.describeSendAsync(PermissionAsksTests.from(host, second.id, "Look", [])), Error);
    await PermissionAsksTests.endAsync(host, turn);

    Assert.areEqual("The settings can't be read.", failure.message);
  }

  @TestMethod
  public async sendsTheAnswersToTwoQuestionsDecidedAtOnceAfterTheirReplyEndedOneAfterTheOther(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ask = (id: string): QuestionAsk => new QuestionAsk(id, "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)]);
    const gate = Promise.withResolvers<void>();
    host.adapter.questionPosts = [ask("msg-1"), ask("msg-2")];
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? gate.promise : Promise.resolve();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Ask me", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.until("the posted questions", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 2);
    host.adapter.questionPosts = [];
    gate.resolve();
    await host.engine.waitForIdle();
    const questions = await host.approvals.listAsync(new ChatIdParams(chat.id));
    const notSent = Resources.formatQuestionReplyNotSent(chat.id, "ServiceException");

    await Promise.all(questions.map(t => host.engine.decideAsync(new ApprovalDecideParams(t.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]))));
    await host.until("both answers sent or one refused", () => host.adapter.requests.length === 3 || host.log.lines.includes(notSent));
    await host.engine.waitForIdle();
    const people = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text);

    Assert.areEqual(2, questions.length);
    Assert.areEqual(0, host.log.lines.filter(t => t === notSent).length, host.log.lines.join("\n"));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual("Ask me|> Which platform?\n\nWeb|> Which platform?\n\nWeb", people.join("|"));
  }

  @TestMethod
  public async sendsAnAnswerHeldBehindASendThatFailsOnceThatSendsRepliesAreFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const send = async (text: string): Promise<MessageSendParams> =>
      await host.askAsync(new MessageSendParams(chat.id, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    host.adapter.questionPosts = [new QuestionAsk("msg-1", "request_user_input_async",
      [new ApprovalQuestion("0", "", "Which platform?", [new QuestionOption("Web", "")], false, true, false)])];
    await host.engine.sendAsync(await send("Ask me"));
    await host.until("the posted question", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1);
    await host.engine.waitForIdle();
    host.adapter.questionPosts = [];
    const questions = await host.approvals.listAsync(new ChatIdParams(chat.id));
    const failure = new RangeError("The window is gone.");
    const answered: Approval[] = [];
    let breaking = true;
    let answering = false;
    using _breaker = FailingDelivery.on(host.events, {
      onEvent: event => {
        if (breaking && event.name === EventName.MessageCreated) {
          breaking = false;
          answering = true;
          throw failure;
        }
      }
    });
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = async work => {
      if (answering) {
        answering = false;
        for (const question of questions)
          answered.push(await host.engine.decideAsync(new ApprovalDecideParams(question.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)])));
      }
      return await runInTransactionAsync(work);
    };

    const error = await host.engine.sendAsync(await send("Again")).then(() => null, (t: unknown) => t);
    await host.engine.waitForIdle();
    const people = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User).map(t => t.details[0]?.text);

    Assert.isTrue(error === failure);
    Assert.areEqual(JSON.stringify([{ replyTo: "msg-1", answerUnsent: true }]), JSON.stringify(answered.map(t => t.payload)));
    Assert.areEqual("Ask me|Again|> Which platform?\n\nWeb", people.join("|"));
    Assert.areEqual(0, (await host.approvals.listUnsentAnswersAsync()).length);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author !== MessageAuthor.User);
    Assert.areEqual(`${MessageStatus.Completed}|${MessageStatus.Failed}|${MessageStatus.Completed}`, replies.map(t => t.status).join("|"), host.log.lines.join("\n"));
  }

  private static hostAsync(): Promise<CoreHost> {
    return CoreHost.createAsync(false, false, undefined, undefined, undefined, new FakeTurnToolSessions());
  }

  private static async startTurnAsync(host: CoreHost, chatId: string, mode: string | null = null): Promise<string> {
    host.adapter.holdUntilAbort = true;
    const before = host.adapter.requests.length;
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Tidy the notes", null, null),
      new RequestedSettings("fake", null, null, null, mode), (await host.providerOfAsync()).id));
    await host.adapter.requested(before + 1);
    const reply = sent.replies[0];
    Assert.isDefined(reply);
    return reply.id;
  }

  private static async chooseAsync(host: CoreHost, chatId: string, responder: ChatResponder): Promise<void> {
    if (!Object.isNull(responder.requested)) {
      await host.answeredByAsync(chatId, responder.requested, responder.providerId);
      return;
    }
    const response = await host.dispatcher.dispatch(new Request("choose", MethodName.ChatResponderSet,
      new ChatResponderParams(chatId, responder, true).toJson()));
    Assert.isFalse(response.hasErrors);
  }

  private static async askDenyingAsync(host: CoreHost, chatId: string, session: string): Promise<PermissionAnswer> {
    const answered = { done: false };
    const asking = host.engine.askPermissionAsync(session, "notes", PermissionAsksTests.lowAsk, new AbortController().signal).finally(() => {
      answered.done = true;
      ChangeSignal.notify();
    });
    await host.until("the ask's card or answer", async () => !Object.isUndefined(await PermissionAsksTests.findPendingAsync(host, chatId)) || answered.done);
    const pending = await PermissionAsksTests.findPendingAsync(host, chatId);
    if (!Object.isUndefined(pending))
      await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "deny"));
    return await asking;
  }

  private static async findPendingAsync(host: CoreHost, chatId: string): Promise<Approval | undefined> {
    return (await host.approvals.listAsync(new ChatIdParams(chatId))).find(t => t.status === ApprovalStatus.Pending);
  }

  private static async pendingAsync(host: CoreHost, chatId: string): Promise<Approval> {
    await host.until("the pending approval", async () => !Object.isUndefined(await PermissionAsksTests.findPendingAsync(host, chatId)));
    const pending = await PermissionAsksTests.findPendingAsync(host, chatId);
    Assert.isDefined(pending);
    return pending;
  }

  private static reasonOf(payload: Approval["payload"]): string | null {
    const reason = PermissionPayload.fromJson(payload).details.find(t => t.label === "Why you're asked");
    return Object.isUndefined(reason) ? null : reason.value;
  }

  private static detailOf(card: Approval, label: string): string | null {
    return PermissionPayload.fromJson(card.payload).details.find(t => t.label === label)?.value ?? null;
  }

  private static cards(host: CoreHost): number {
    return host.listener.events.filter(t => t.name === EventName.ApprovalCreated).length;
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync("fake", names.join(" "));
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static from(host: CoreHost, targetId: string, text: string, mentioned: readonly Teammate[]): MessageSendParams {
    const token = SenderEnvironment.read(host.adapter.requests.at(-1)?.environment ?? {});
    return new MessageSendParams(targetId, text, null, null, [], mentioned.map(t => t.id), null, token);
  }

  private static async chatAsync(host: CoreHost, chatId: string): Promise<readonly unknown[]> {
    return await host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async endAsync(host: CoreHost, ...replies: string[]): Promise<void> {
    host.adapter.holdUntilAbort = false;
    for (const reply of replies)
      await host.engine.cancelAsync(new MessageIdParams(reply));
    await host.engine.waitForIdle();
  }
}
