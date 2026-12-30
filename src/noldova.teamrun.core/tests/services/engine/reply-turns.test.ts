/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ApprovalAsk, Resources, SharedMcpSelection, SignInCheck, TeammateCommand, TurnDetail, TurnOutcome, type TurnRequest, TurnResult, TurnStart, TurnWake } from "@noldova/teamrun.core";
import { AbilityCell, AbilitySource, ApprovalDecideParams, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, AttachmentInput, AuthStatus, type BackgroundTask, BackgroundTaskIdParams, type ChatMember, ChatMemberModeParams,
  ChatCreateParams, ChatIdParams, ChatMemberParams, ChatPlanFirstParams, ChatRewindParams, CommandStartParams, DetailKind, EventName, Harness, InstructionKey, MentionToken,
  Message, MessageIdParams, MessageListParams, MessageSendParams, type MessageSendResult, MessageStatus, ObservedSettings, OwnMcpServer, OwnMcpServerState, type Provenance,
  ProviderAbilities, ProviderAbility, ProviderEnabledParams, ProviderKind, ReplyAction, ReplyPlan, RequestedSettings, RoleApplication, SenderEnvironment, SharedMcpProviderSetParams,
  SharedMcpServerDefinition, SharedMcpTransport, type Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ReplyTurnsTests {
  @TestMethod
  @TestData("person", "working")
  @TestData("person", "plan")
  @TestData("person", "read")
  @TestData("teammate", "working")
  @TestData("teammate", "plan")
  @TestData("teammate", "read")
  public async resumesAReplyToAMessageFromAnotherTeammate(origin: string, mode: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    host.adapter.modeIds = ["bypass", "plan", "read"];
    host.adapter.readOnlyModes = ["plan", "read"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const source = await host.createChatAsync(project);
    const target = await host.createChatAsync(project);
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, providerId, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, providerId, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(source.id, alice.id));
    await host.chats.addMemberAsync(new ChatMemberParams(target.id, bob.id));
    const sends: Promise<MessageSendResult>[] = [];
    const requests: TurnRequest[] = [];
    host.adapter.runTurn = async (request, listener) => {
      requests.push(request);
      const session = origin === "teammate" && requests.length === 1 ? "alice" : "bob";
      const observed = new ObservedSettings("fake", null, null, "1");
      await listener.onStartedAsync(new TurnStart(session, request.requiresSession, null));
      if (session === "alice") {
        const sender = SenderEnvironment.read(request.environment);
        Assert.isNotNull(sender);
        sends.push(host.engine.sendAsync(new MessageSendParams(target.id, "@Bob check", null, null, [], [bob.id], null, sender)));
        await Promise.allSettled(sends);
      }
      else {
        await listener.onDetailAsync(new TurnDetail(DetailKind.Text, request.requiresSession ? "After" : "Before", null, "part"));
        if (!request.requiresSession) {
          if (mode === "plan")
            listener.onPlanReturned?.();
          if (mode === "read")
            listener.onWorkingMode?.("read");
          listener.onProgramExit?.(143, null);
          return new TurnResult(TurnOutcome.Failed, session, observed, "exit 143");
        }
      }
      return new TurnResult(TurnOutcome.Completed, session, observed, null);
    };
    if (origin === "person")
      sends.push(host.engine.sendAsync(new MessageSendParams(target.id, "@Bob check", null, null, [], [bob.id])));
    else
      await host.engine.sendAsync(new MessageSendParams(source.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const sent = await Listed.at(sends, 0);
    const answer = Listed.at(sent.replies, 0);
    Assert.areEqual(bob.id, answer.teammateId);
    await host.engine.waitForIdle();
    Assert.areEqual(origin === "person" ? 2 : 3, requests.length);
    const resumed = Listed.at(requests, -1);
    Assert.areEqual(mode === "plan", resumed.requested.planFirst);
    if (mode === "read")
      Assert.areEqual("read", resumed.requested.mode);
    Assert.areEqual(mode === "working", resumed.provider?.ownMcpServers);
    Assert.areEqual(mode === "working" ? "search" : String.empty, resumed.sharedServers.map(t => t.name).join());
    const reply = await ReplyTurnsTests.messageAsync(host, answer.id);
    Assert.areEqual("Before,After", reply.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join());
    Assert.areEqual("bob", resumed.resumeNativeSessionId);
    Assert.isTrue(resumed.requiresSession);
    Assert.areEqual(Resources.continueAfterExit, resumed.prompt);
  }

  @TestMethod
  public async withdrawsAnInterruptedProgramsApprovalBeforeContinuing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const ended = Promise.withResolvers<void>();
    let replyId = String.empty;
    let status: MessageStatus | undefined;
    let pending = -1;
    let withdrawn = false;
    host.adapter.runTurn = async (request, listener) => {
      const observed = new ObservedSettings("fake", null, null, "1");
      await listener.onStartedAsync(new TurnStart("kept", request.requiresSession, null));
      if (request.requiresSession) {
        status = (await ReplyTurnsTests.messageAsync(host, replyId)).status;
        pending = (await host.approvals.listPendingAsync(replyId)).length;
        return new TurnResult(TurnOutcome.Completed, "kept", observed, null);
      }
      const ask = new ApprovalAsk("Inspect", ApprovalKind.Tool, "Inspect", "Inspect", null,
        [new ApprovalOption("yes", "Approve", ApprovalOutcome.Approved, ApprovalScope.Once)]);
      void listener.onApprovalRequested(ask).catch(() => { withdrawn = true; });
      await ended.promise;
      listener.onProgramExit?.(0, null);
      return new TurnResult(TurnOutcome.Failed, "kept", observed, "exit 0");
    };
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "go", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    replyId = Listed.at(sent.replies, 0).id;
    try {
      await host.until("the first program's approval", async () => (await host.approvals.listPendingAsync(replyId)).length === 1, host.runs());
    }
    finally {
      ended.resolve();
    }
    await host.engine.waitForIdle();
    Assert.areEqual(0, pending);
    Assert.areEqual(MessageStatus.Running, status);
    Assert.isTrue(withdrawn);
  }

  @TestMethod
  @TestData("command", "working")
  @TestData("command", "plan")
  @TestData("command", "read")
  @TestData("sub-agent", "working")
  @TestData("sub-agent", "plan")
  @TestData("sub-agent", "read")
  @TestData("compaction", "working")
  public async continuesAnInterruptedWakeInItsOwnSessionUnlessCompacting(source: string, mode: string): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined,
      () => Promise.resolve(new TeammateCommand("acme teamrun", { PATH: "/command" })), null, true, undefined, () => true);
    const chat = await host.createChatAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    host.adapter.modeIds = ["ask", "plan", "read"];
    host.adapter.readOnlyModes = ["plan", "read"];
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, providerId, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const sender = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
    Assert.isNotNull(sender);
    let adopted = false;
    let servers = String.empty;
    host.adapter.holdTurn = async (request, signal) => {
      adopted = request.adoptSender(sender);
      servers = (await request.selectServersAsync(signal)).servers.map(t => t.name).join();
    };
    const cause = source === "sub-agent" ? TurnWake.subAgent("child", "Review") : source === "compaction"
      ? new TurnWake(null, null, true) : new TurnWake("item-1", "npm run dev");
    const wake = await listener.onWakeAsync(cause);
    Assert.isNotNull(wake);
    await wake.onStartedAsync(new TurnStart("session-1", true, null));
    if (mode === "plan")
      wake.onPlanReturned();
    if (mode === "read")
      wake.onWorkingMode("read");
    wake.onProgramExit(0, null);
    wake.end(new TurnResult(TurnOutcome.Failed, "session-1", new ObservedSettings("fake", null, null, null), "exit 0"));
    await wake.whenReplyEndsAsync();
    await host.engine.waitForIdle();
    Assert.areEqual(source === "compaction" ? 1 : 2, host.adapter.requests.length);
    if (source === "compaction") {
      const reply = Listed.at(await host.messages.listAsync(new MessageListParams(chat.id, null)), -1);
      Assert.areEqual(MessageStatus.Failed, reply.status);
      Assert.isTrue(reply.details.some(t => t.text.includes(Resources.programClosed)));
    }
    else {
      const next = Listed.at(host.adapter.requests, 1);
      const first = Listed.at(host.adapter.requests, 0);
      Assert.areEqual(mode === "plan", next.requested.planFirst);
      if (mode === "read")
        Assert.areEqual("read", next.requested.mode);
      Assert.areEqual(mode === "working", next.provider?.ownMcpServers);
      Assert.areEqual(mode === "working" ? "search" : String.empty, next.sharedServers.map(t => t.name).join());
      Assert.areEqual(first.instructions, next.instructions);
      Assert.areEqual(first.scratchDirectory, next.scratchDirectory);
      Assert.areEqual(JSON.stringify(first.memory), JSON.stringify(next.memory));
      Assert.areEqual(first.compactsWhenIdle, next.compactsWhenIdle);
      Assert.areEqual("/command", next.environment["PATH"]);
      Assert.isTrue(adopted);
      Assert.areEqual((await first.selectServersAsync()).servers.map(t => t.name).join(), servers);
      Assert.areEqual("session-1", next.resumeNativeSessionId);
      Assert.isTrue(next.requiresSession);
      Assert.areEqual(Resources.continueAfterExit, next.prompt);
    }
  }

  @TestMethod
  public async neverSendsAContinuationAsAReplacementForCompact(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const send = async (text: string): Promise<void> => {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null), new RequestedSettings("fake", null, null), provider.id));
      await host.engine.waitForIdle();
    };
    await send("start");
    const requests: TurnRequest[] = [];
    host.adapter.runTurn = async (request, listener) => {
      requests.push(request);
      listener.onProgramExit?.(0, null);
      return new TurnResult(TurnOutcome.Failed, "session-1", new ObservedSettings("fake", null, null, null), "exit 0");
    };
    await send("/compact");
    Assert.areEqual("true", requests.map(t => t.compacts).join());
  }

  @TestMethod
  @TestData("again")
  @TestData("unopened")
  @TestData("early exit")
  @TestData("returned")
  @TestData("approved")
  @TestData("enabled")
  @TestData("crash")
  @TestData("restricted")
  public async keepsTheFirstPartOfAnInterruptedReply(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    if (change === "restricted")
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "bypass"));
    if (change === "approved")
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const requests: TurnRequest[] = [];
    host.adapter.runTurn = async (request, listener) => {
      requests.push(request);
      const observed = new ObservedSettings("fake", null, null, "1");
      if (requests.length > 1 && (change === "unopened" || change === "early exit")) {
        if (change === "early exit")
          listener.onProgramExit?.(0, null);
        return TurnResult.ofUnopenedSession("kept", observed, "unavailable");
      }
      await listener.onStartedAsync(new TurnStart("kept", requests.length > 1, null));
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, requests.length === 1 ? "First" : "Second", null, "same"));
      if (requests.length > 1)
        return new TurnResult(TurnOutcome.Completed, "kept", observed, null);
      if (change === "approved") {
        listener.onPlanLeft?.();
        await listener.onPlanLeftAsync("ask");
      }
      if (change === "returned")
        listener.onPlanReturned?.();
      if (change === "restricted")
        await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "ask"));
      if (change === "enabled")
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      listener.onProgramExit?.(0, null);
      if (change === "crash")
        listener.onProgramExit?.(1, null);
      return new TurnResult(TurnOutcome.Failed, "kept", observed, "failure");
    };
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(change === "crash" || change === "restricted" ? 1 : 2, requests.length);
    if (change === "restricted")
      Assert.isTrue(reply.details.some(t => t.text.includes(Resources.formatModeCeilingChanged("Bob", "Fake provider"))));
    Assert.areEqual("kept", reply.provenance?.nativeSessionId);
    Assert.areEqual("kept", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId);
    if (requests.length === 2)
      Assert.areEqual(change === "returned" || change === "enabled", Listed.at(requests, 1).requested.planFirst);
    if (change === "approved")
      Assert.areEqual("ask", Listed.at(requests, 1).requested.mode);
    if (change === "again")
      Assert.areEqual("First,Second", reply.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join());
  }

  @TestMethod
  public async doesNotResumeWhenStopEndsTheProgram(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const started = Promise.withResolvers<void>();
    let turns = 0;
    host.adapter.runTurn = async (_, listener, signal) => {
      ++turns;
      await listener.onStartedAsync(new TurnStart("kept", false, null));
      const stopped = Promise.withResolvers<void>();
      signal.addEventListener("abort", () => stopped.resolve(), { once: true });
      started.resolve();
      await stopped.promise;
      listener.onProgramExit?.(null, "SIGTERM");
      return new TurnResult(TurnOutcome.Interrupted, "kept", new ObservedSettings("fake", null, null, "1"), null);
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "start", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    const id = Listed.at(sent.replies, 0).id;
    await started.promise;
    await host.engine.cancelAsync(new MessageIdParams(id));
    await host.engine.waitForIdle();
    const reply = await ReplyTurnsTests.messageAsync(host, id);
    Assert.areEqual(1, turns);
    Assert.areEqual(MessageStatus.Cancelled, reply.status);
    Assert.isFalse(reply.details.some(t => t.text.includes("closed from outside TeamRun")));
  }

  @TestMethod
  @TestData(null, "SIGHUP", false)
  @TestData(null, "SIGINT", false)
  @TestData(null, "SIGTERM", false)
  @TestData(129, null, false)
  @TestData(130, null, false)
  @TestData(137, null, false)
  @TestData(143, null, false)
  @TestData(0, null, false)
  @TestData(0, null, true)
  @TestData(null, "SIGKILL", true)
  public async resumesOnceAfterTheProviderProgramCloses(code: number | null, signal: string | null, twice: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const requests: TurnRequest[] = [];
    host.adapter.runTurn = async (request, listener) => {
      requests.push(request);
      await listener.onStartedAsync(new TurnStart("kept", requests.length > 1, null));
      const observed = new ObservedSettings("fake", null, null, "1");
      if (requests.length === 1)
        listener.onProgramExit?.(code, signal);
      else if (twice && requests.length === 2)
        listener.onProgramExit?.(code === 0 ? 143 : 0, null);
      else
        return new TurnResult(TurnOutcome.Completed, "kept", observed, null);
      return new TurnResult(TurnOutcome.Failed, "kept", observed, "raw exit code");
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "start", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(2, requests.length);
    Assert.areEqual("kept", Listed.at(requests, 1).resumeNativeSessionId);
    Assert.areEqual(twice ? MessageStatus.Failed : MessageStatus.Completed, reply.status);
    const text = reply.details.map(t => t.text).join("\n");
    Assert.isTrue(text.includes(code === 0 ? "The program closed before the reply finished" : "closed from outside TeamRun"), text);
    Assert.isFalse(text.includes("exit code"), text);
    Assert.isTrue(host.log.lines.some(t => t.includes(`closed during a reply (code ${String(code)}, signal ${String(signal)})`)));
    Assert.areEqual(Resources.continueAfterExit, Listed.at(requests, 1).prompt);
    Assert.areEqual(twice, text.includes(code === 0 ? "closed from outside TeamRun" : "The program closed before the reply finished"));
  }

  @TestMethod
  @TestData(1, null, "kept", "original failure")
  @TestData(null, "SIGSEGV", "kept", "original failure")
  @TestData(143, null, null, "closed from outside TeamRun")
  @TestData(0, null, null, "The program closed before the reply finished")
  public async neverStartsAFreshReplyAfterACrashOrWithoutASession(code: number | null, signal: string | null, session: string | null, reason: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    let turns = 0;
    host.adapter.runTurn = async (_, listener) => {
      ++turns;
      if (!Object.isNull(session))
        await listener.onStartedAsync(new TurnStart(session, false, null));
      listener.onProgramExit?.(code, signal);
      return new TurnResult(TurnOutcome.Failed, session, new ObservedSettings("fake", null, null, "1"), "original failure");
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "start", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(1, turns);
    Assert.areEqual(MessageStatus.Failed, reply.status);
    const text = reply.details.map(t => t.text).join("\n");
    Assert.isTrue(text.includes(reason), text);
  }

  @TestMethod
  public async givesATurnItsAdaptersBackgroundSubAgentsNoteOnlyWhenTheAdapterHasOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "keeps them", null, null), settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    host.adapter.backgroundSubAgentsNote = InstructionKey.SubAgentsCopilot;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "ends them", null, null), settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    const firstInstructions = Listed.at(host.adapter.requests, 0).instructions;
    Assert.isNotNull(firstInstructions);
    const note = Resources.instructionDefaultOf(InstructionKey.SubAgentsCopilot);
    Assert.isFalse(firstInstructions.includes(note));
    Assert.isTrue(host.adapter.requests.at(1)?.instructions?.includes(`${Resources.planToolInstructions}\n${Resources.formatScratchNote(host.context.chatScratch.pathOf(chat.id))}\n${note}`) === true);
  }

  @TestMethod
  public async tellsATeammateToAnswerAMessageSentWhileItRepliesOnlyWhenItsProviderTakesOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const provider = await host.providerOfAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "takes none", null, null), settings, provider.id));
    await host.engine.waitForIdle();
    const { id, displayName, abilities } = host.adapter.descriptor;
    Assert.isNotNull(abilities);
    host.adapter.descriptor = new ProviderKind(id, displayName, true, false, null, null, false, null, false, null, false, null,
      new ProviderAbilities({ ...abilities.cells, [ProviderAbility.SteerTurn]: AbilityCell.works(AbilitySource.Outside) }));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "takes one", null, null), settings, provider.id));
    await host.engine.waitForIdle();

    Assert.areEqual("false:true", host.adapter.requests.map(t => String(t.instructions?.includes(Resources.steeredInstructions))).join(":"));
  }

  @TestMethod
  public async makesTheChatsScratchFolderForItsFirstTurnAndHandsEachTurnTheSameOneOutsideTheChatsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.chats.createAsync(new ChatCreateParams(null, null))];
    const settings = new RequestedSettings("fake", null, null);
    Assert.areEqual(0, host.context.chatScratch.list().length);

    for (const id of [chat.id, chat.id, other.id]) {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(id, "go", null, null), settings, (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    }

    const scratch = host.context.chatScratch.pathOf(chat.id);
    Assert.areEqual([scratch, scratch, host.context.chatScratch.pathOf(other.id)].join(","), host.adapter.requests.map(t => t.scratchDirectory).join(","));
    Assert.areEqual([chat.id, other.id].sort().join(","), [...host.context.chatScratch.list()].sort().join(","));
    Assert.isTrue(host.adapter.requests.every(t => t.instructions?.includes(Resources.formatScratchNote(t.scratchDirectory ?? String.empty)) === true));
    Assert.isTrue(host.adapter.requests.every(t => !t.workingDirectory.startsWith(t.scratchDirectory ?? String.empty) && !(t.scratchDirectory ?? String.empty).startsWith(t.workingDirectory)));
  }

  @TestMethod
  public async handsEachTurnItsTeammatesOwnMemoryFolderTheSettingAsItStartsAndEveryProfileOfItsKind(): Promise<void> {
    let follows = true;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, true, undefined, undefined, undefined, () => follows);
    const chat = await host.createChatAsync();
    const work = await host.createProviderAsync("fake", "Work");
    const home = await host.createProviderAsync("fake", "Home");
    host.registry.register(new FakeProviderAdapter("other"));
    const other = await host.createProviderAsync("other", "Other");
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", work.id, Harness.Provider, "model-b", "low"));

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "go", null, null), new RequestedSettings("fake", null, null), home.id));
    await host.engine.waitForIdle();
    follows = false;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    const memory = join(host.context.dataDirectory, "memory");
    Assert.areEqual(JSON.stringify([[join(memory, Listed.at(sent.replies, 0).teammateId ?? "none"), true], [join(memory, bob.id), false]]),
      JSON.stringify(host.adapter.requests.map(t => [t.memory?.ownFolder, t.memory?.followsTeammate])));
    Assert.areEqual(JSON.stringify([work.profileDir, home.profileDir].sort()), JSON.stringify([...host.adapter.requests.at(1)?.memory?.profileFolders ?? []].sort()));
    Assert.isFalse(host.adapter.requests.some(t => t.memory?.profileFolders.includes(other.profileDir) ?? true));
  }

  @TestMethod
  public async retainsAFreshSessionRequirementAfterAnAttemptFailsBeforeStarting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "kept", null, null), settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const removed = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "remove", null, null),
      settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, removed.sent.id, false));
    host.adapter.failBeforeStart = true;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "failed attempt", null, null), settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    Assert.isNull((await host.chats.listMembersAsync(new ChatIdParams(chat.id)))[0]?.nativeSessionId ?? null);
    host.adapter.failBeforeStart = false;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "retry", null, null), settings, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    Assert.isNull(Listed.at(host.adapter.requests, 3).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("User: kept"));
    Assert.isNotNull((await host.chats.listMembersAsync(new ChatIdParams(chat.id)))[0]?.nativeSessionId ?? null);
  }

  @TestMethod
  public async asksAResumedSessionToCompactOnlyWhenTheTextLeftAfterTheMentionsIsTheCommandAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", provider.id, Harness.Provider, "model-b", "low"));
    const file = [new AttachmentInput("notes.txt", "text/plain", Buffer.from("notes").toString("base64"), null)];
    const send = async (text: string, teammate: string | null, attachments: AttachmentInput[] = []): Promise<void> => {
      await host.engine.sendAsync(Object.isNull(teammate) ? await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)
        : new MessageSendParams(chat.id, text, null, null, attachments, [teammate]));
      await host.engine.waitForIdle();
    };

    await send("/compact", null);
    await send("start", null);
    await send(" /compact ", null);
    await send("@Bob /compact", bob.id);
    await send("@Bob start", bob.id);
    await send(`${MentionToken.format(bob.id, "Bob")} /compact`, bob.id);
    await send("@Bob /compact now", bob.id);
    await send("@Bob /compact", bob.id, file);

    Assert.areEqual("false,true,false,true,false,false", host.adapter.requests.map(t => t.compacts).join(","));
    Assert.areEqual("session-1", Listed.at(host.adapter.requests, 1).resumeNativeSessionId);
    const answered = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.details.some(d => d.text === Resources.nothingToCompact));
    Assert.areEqual(`${MessageStatus.Completed},${MessageStatus.Completed}`, answered.map(t => t.status).join(","));
    Assert.areEqual(`${await host.answererAsync(chat.id)},${bob.id}`, answered.map(t => String(t.teammateId)).join(","));
  }

  @TestMethod
  public async answersACompactWithTheRowsReasonWhenItsProviderCantCompactAndAsksNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.createProviderAsync();
    const abilities = host.adapter.descriptor.abilities;
    Assert.isNotNull(abilities);
    const cells: Record<ProviderAbility, AbilityCell> = { ...abilities.cells };
    for (const ability of Object.values(ProviderAbility))
      cells[ability] = AbilityCell.works(AbilitySource.Acp);
    host.adapter.descriptor = new ProviderKind("fake", "Fake provider", true, false, null, null, false, null, false, null, false, null,
      new ProviderAbilities({ ...cells, [ProviderAbility.Compact]: AbilityCell.cannot("it lists no compact command") }));
    const send = async (text: string): Promise<void> => {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
      await host.engine.waitForIdle();
    };

    await send("start");
    await send("/compact");

    Assert.areEqual("false", host.adapter.requests.map(t => t.compacts).join(","));
    const answered = (await host.messages.listAsync(new MessageListParams(chat.id, null)))
      .filter(t => t.details.some(d => d.text === Resources.formatCompactRefused("Fake provider", "it lists no compact command")));
    Assert.areEqual(MessageStatus.Completed, answered.map(t => t.status).join(","));
  }

  @TestMethod
  public async passesAMessageThatIsOnlyASlashCommandAsTheTurnsCommandWithoutItsMentionsAndWithItsFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", provider.id, Harness.Provider, "model-b", "low"));
    const file = [new AttachmentInput("notes.txt", "text/plain", Buffer.from("notes").toString("base64"), null)];
    const send = async (text: string, teammate: string | null, attachments: AttachmentInput[] = []): Promise<void> => {
      await host.engine.sendAsync(Object.isNull(teammate) ? await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)
        : new MessageSendParams(chat.id, text, null, null, attachments, [teammate]));
      await host.engine.waitForIdle();
    };

    await send("/review src", null);
    await send("please /review", null);
    await send("/usr/bin/env", null);
    await send(" /init  ", null);
    await send("/", null);
    await send("@Bob /review", bob.id);
    await send(`${MentionToken.format(bob.id, "Bob")} /review now`, bob.id);
    await send("@Bob /review", bob.id, file);

    Assert.areEqual("/review src,null,null,/init,null,/review,/review now,/review", host.adapter.requests.map(t => String(t.command)).join(","));
    Assert.areEqual(1, host.adapter.requests.at(7)?.attachments.length);
  }

  @TestMethod
  public async resumesTheFreshSessionAfterAResumeFallsBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", provider.id, Harness.Provider, "model-b", "low"));
    const settings = new RequestedSettings("fake", null, null);
    const send = async (text: string, teammate: string | null): Promise<string> => {
      const sent = await host.engine.sendAsync(Object.isNull(teammate) ? await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        settings, (await host.providerOfAsync()).id)
        : new MessageSendParams(chat.id, text, null, null, [], [teammate]));
      await host.engine.waitForIdle();
      return Listed.at(sent.replies, 0).id;
    };
    await send("first", null);
    await send("@Bob start", bob.id);
    host.adapter.unresumable = ["session-1", "session-2"];
    const fellBack = await send("second", null);
    const bobFellBack = await send("@Bob again", bob.id);

    Assert.areEqual("session-1", Listed.at(host.adapter.requests, 2).resumeNativeSessionId);
    Assert.areEqual("session-2", Listed.at(host.adapter.requests, 3).resumeNativeSessionId);
    for (const [id, session] of [[fellBack, "session-3"], [bobFellBack, "session-4"]] as const) {
      const reply = await ReplyTurnsTests.messageAsync(host, id);
      Assert.areEqual(MessageStatus.Completed, reply.status);
      Assert.areEqual(session, reply.provenance?.nativeSessionId);
      Assert.isFalse(reply.provenance?.resumedNativeSession ?? true);
      Assert.isTrue(reply.details.some(t => t.text.startsWith("Fixture could not resume")));
    }
    Assert.areEqual("session-4", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId);

    await send("third", null);
    await send("@Bob once more", bob.id);
    Assert.areEqual("session-3", Listed.at(host.adapter.requests, 4).resumeNativeSessionId);
    Assert.areEqual("session-4", Listed.at(host.adapter.requests, 5).resumeNativeSessionId);
    Assert.isTrue((await ReplyTurnsTests.memberAsync(host, chat.id, bob.id)).resumedNativeSession);
  }

  @TestMethod
  public async exchangesInMentionOrderWithIndependentSessionsAndInterveningContext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Review carefully", provider.id, Harness.Provider, "model-a", "high"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Implement carefully", provider.id, Harness.Provider, "model-b", "low"));
    host.adapter.detailTexts = ["First answer"];
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice discuss", null, null, [], [bob.id, alice.id, bob.id]));
    Assert.areEqual("Bob,Alice", sent.replies.map(t => t.teammateName).join(","));
    Assert.areEqual("Bob,Alice", sent.sent.mentions.map(t => t.name).join(","));
    Assert.isTrue(sent.replies.every(t => t.status === MessageStatus.Pending && t.inReplyTo === sent.sent.id && Object.isNull(t.startedAt)));
    await host.engine.waitForIdle();
    const first = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    const second = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 1).id);
    const firstStarted = first.startedAt;
    const firstEnded = first.endedAt;
    const secondStarted = second.startedAt;
    Assert.isNotNull(firstStarted);
    Assert.isNotNull(firstEnded);
    Assert.isNotNull(secondStarted);
    Assert.isTrue(firstStarted >= sent.sent.createdAt);
    Assert.isTrue(secondStarted >= firstEnded);
    Assert.areEqual(sent.sent.createdAt, second.createdAt);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 0).prompt.includes("You are @Bob, a teammate in this TeamRun chat."));
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes("@Bob: First answer"));
    Assert.areEqual(Resources.formatTeammateInstructions("Implement carefully", Resources.defaultCommand, false, null, host.adapter.requests.at(0)?.scratchDirectory ?? null),
      host.adapter.requests.at(0)?.instructions);
    Assert.areEqual(Resources.formatTeammateInstructions("Review carefully", Resources.defaultCommand, false, null, host.adapter.requests.at(1)?.scratchDirectory ?? null),
      host.adapter.requests.at(1)?.instructions);
    Assert.areEqual(RoleApplication.Instructions, (await host.messages.findAsync(Listed.at(sent.replies, 1).id))?.provenance?.roleApplied);
    Assert.areEqual(2, (await host.chats.listMembersAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(1, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual("session-1", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId);
    Assert.areEqual("session-2", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.nativeSessionId);
    const again = await host.engine.sendAsync(new MessageSendParams(chat.id, "Continue", null, null, [], [], bob.id));
    await host.engine.waitForIdle();
    Assert.areEqual("session-1", Listed.at(host.adapter.requests, 2).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.includes("@Alice: First answer"));
    Assert.isFalse(Listed.at(host.adapter.requests, 2).prompt.includes("@Bob: First answer"));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(again.replies, 0).id))?.status);
    Assert.areEqual(1, host.listener.count(EventName.StateInvalidated));
    Assert.isTrue((await ReplyTurnsTests.memberAsync(host, chat.id, bob.id)).resumedNativeSession);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Default speaks", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    Assert.isNull(Listed.at(host.adapter.requests, 3).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("@Alice: First answer"));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice follow up", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Default returns", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    Assert.areEqual("session-4", Listed.at(host.adapter.requests, 5).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 5).prompt.includes("@Alice: First answer"));
  }

  @TestMethod
  public async letsAWokenTeammatesProviderReadWhetherItPlansFirstNowAfterItsFirstReplyEndedAndPlanFirstWasTurnedOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    const before = await wake.plansFirstNowAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const after = await wake.plansFirstNowAsync();
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual("false false true", `${String(wake.planFirst)} ${String(before)} ${String(after)}`);
  }

  @TestMethod
  public async startsAQueuedOrWokenTeammateReplyInTheModeItsChatHasForItWhenTheReplyStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass", "plan"];
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const choose = async (teammate: Teammate, mode: string): Promise<void> => {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    };
    for (const teammate of [ada, bob]) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
      await choose(teammate, "bypass");
    }
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      await choose(bob, "ask");
    };

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();
    await choose(bob, "plan");
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    const woken = Listed.at(await host.messages.listAsync(new MessageListParams(chat.id, null)), -1);
    Assert.areEqual("bypass,ask", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
    const replies = await Promise.all(sent.replies.map(t => ReplyTurnsTests.messageAsync(host, t.id)));
    Assert.areEqual("bypass,ask", replies.map(t => String(ReplyTurnsTests.provenanceOf(t).requested.mode)).join(","));
    Assert.areEqual([Listed.at(sent.replies, 1).id, "plan", MessageStatus.Completed].join(","),
      [woken.inReplyTo, ReplyTurnsTests.provenanceOf(woken).requested.mode, woken.status].join(","));
  }

  @TestMethod
  public async startsAReplyInAReadOnlyModeOrPlanningFirstWithNoSharedServersAndItsProvidersOwnOffAndKeepsBothInAModeThatChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    host.adapter.sharedServerUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    const chat = await host.createChatAsync();

    for (const mode of ["ask", "plan"]) {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, mode, null, null),
        new RequestedSettings("fake", null, null, null, mode), provider.id));
      await host.engine.waitForIdle();
    }
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), provider.id));
    await host.engine.waitForIdle();

    Assert.isTrue(provider.ownMcpServers);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", false, true, "search"), new LaunchSeen("plan", false, false, ""),
      new LaunchSeen("ask", true, false, "")]),
      JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
  }

  @TestMethod
  public async startsAReplyPlanningFirstWithNoSharedServersWhenPlanFirstTurnsOnWhileItsSharedServersAreChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    host.sharedServers.selectAsync = async (chosen, teammateId, folder, consent) => {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      await host.engine.planFirstAsync(chat.id);
      return await select(chosen, teammateId, folder, consent);
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(true, reply.provenance?.requested.planFirst);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", true, false, "")]), JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
    Assert.areEqual(0, host.adapter.plannedSessions.length);
  }

  @TestMethod
  public async selectsTheSharedServersOfAReplyThatPlannedOnlyWhileItsApprovedPlanLetsItWorkAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    let selections = 0;
    host.sharedServers.selectAsync = async (chosen, teammateId, folder, consent) => {
      selections += 1;
      const selected = await select(chosen, teammateId, folder, consent);
      return new SharedMcpSelection(selected.servers, ["One was left out."], selected.values);
    };
    const seen: string[] = [];
    host.adapter.holdTurn = async request => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      const look = async (): Promise<void> => {
        seen.push((await request.selectServersAsync()).servers.map(t => t.name).join());
      };
      await look();
      listener.onPlanLeft?.();
      await look();
      await listener.onDetailAsync(new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy", false, true).toJson(), "plan-text"));
      await look();
      listener.onPlanReturned?.();
      await look();
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", true, false, "")]), JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
    Assert.areEqual(JSON.stringify(["", "", "search", ""]), JSON.stringify(seen));
    Assert.areEqual(1, selections);
    Assert.areEqual(1, reply.details.filter(t => t.text === "One was left out.").length);
  }

  @TestMethod
  public async givesNoSharedServersAndNoNotesOnceTheirSelectionEndedOrPlanFirstWasTurnedOnMeanwhileAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    host.adapter.planExitKind = "ExitPlan";
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const stop = new AbortController();
    let duringAsync: () => Promise<void> = () => Promise.resolve();
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    host.sharedServers.selectAsync = async (chosen, teammateId, folder, consent) => {
      const selected = await select(chosen, teammateId, folder, consent);
      await duringAsync();
      return new SharedMcpSelection(selected.servers, ["One was left out."], selected.values);
    };
    const seen: string[] = [];
    host.adapter.holdTurn = async request => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      await listener.onApprovalRequested(new ApprovalAsk("Plan", ApprovalKind.Tool, "ExitPlan", "Plan", null,
        [new ApprovalOption("yes", "Approve", ApprovalOutcome.Approved, ApprovalScope.Once)]));
      Assert.isTrue(await listener.onPlanLeavingAsync?.() === true);
      listener.onPlanLeft?.();
      await listener.onDetailAsync(new TurnDetail(DetailKind.Plan, "Tidy", new ReplyPlan([], null, "# Tidy", false, true).toJson(), "plan-text"));
      const look = async (signal?: AbortSignal): Promise<void> => {
        seen.push((await request.selectServersAsync(signal)).servers.map(t => t.name).join());
      };
      duringAsync = () => {
        stop.abort();
        return Promise.resolve();
      };
      await look(stop.signal);
      duringAsync = () => {
        host.engine.planFirstRequested(chat.id);
        return Promise.resolve();
      };
      await look();
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    const replyId = Listed.at(sent.replies, 0).id;
    await host.until("the plan's approval", async () => (await host.approvals.listPendingAsync(replyId)).length === 1, host.runs());
    await host.engine.decideAsync(new ApprovalDecideParams(Listed.at(await host.approvals.listPendingAsync(replyId), 0).id, "yes"));
    await host.engine.waitForIdle();

    const reply = await ReplyTurnsTests.messageAsync(host, replyId);
    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.areEqual(JSON.stringify(["", ""]), JSON.stringify(seen));
    Assert.isFalse(reply.details.some(t => t.text === "One was left out."));
  }

  @TestMethod
  public async startsAReplyWithTheSettingsItReadWhenAChangeRestrictsNoneOfThemBeforeOrAfterItsLastCheck(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    host.sharedServers.selectAsync = (chosen, teammateId, folder, consent) => {
      host.engine.restrict(null);
      return select(chosen, teammateId, folder, consent);
    };
    const runTurn = host.adapter.runTurn.bind(host.adapter);
    host.adapter.runTurn = (request, listener, signal) => {
      host.engine.restrict(chat.id);
      return runTurn(request, listener, signal);
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(false, reply.provenance?.requested.planFirst);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", false, true, "search")]), JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
    Assert.areEqual(0, host.adapter.plannedSessions.length);
  }

  @TestMethod
  public async startsAReplyThatPlansFirstAsItReadWhenItsEpochMovesWithoutReadingPlanFirstAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const find = host.chats.findAsync.bind(host.chats);
    host.chats.findAsync = (id, transaction) => {
      host.engine.restrict(chat.id);
      return find(id, transaction);
    };

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", true, false, "")]), JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
    Assert.areEqual(0, host.adapter.plannedSessions.length);
  }

  @TestMethod
  public async startsNothingWhenPlanFirstTurnsOnWhileItsCheckpointIsTakenButStartsAsItReadWhenAnotherChangeComesThen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    const capture = host.checkpoints.captureAsync.bind(host.checkpoints);
    let planning = false;
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (started.length === 0 && !Object.isNull(token))
        started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "sleep 600", "Wait long")));
    };
    host.checkpoints.captureAsync = async (request, signal) => {
      host.engine.restrict(null);
      if (planning) {
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
        await host.engine.planFirstAsync(chat.id);
      }
      return await capture(request, signal);
    };

    const first = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();
    const [command] = started;
    Assert.isDefined(command);
    await host.tasks.stop(new BackgroundTaskIdParams(command.id));
    await host.engine.waitForIdle();
    planning = true;
    const second = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "second", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();
    const launches = ReplyTurnsTests.launchesOf(host.adapter.requests);
    planning = false;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "third", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    const begun = await ReplyTurnsTests.messageAsync(host, Listed.at(first.replies, 0).id);
    const stopped = await ReplyTurnsTests.messageAsync(host, Listed.at(second.replies, 0).id);
    Assert.areEqual(3, host.checkpoints.captures.length);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", false, true, "search")]), JSON.stringify(launches));
    Assert.areEqual(JSON.stringify([MessageStatus.Completed, MessageStatus.Completed]), JSON.stringify([begun.status, stopped.status]));
    Assert.areEqual(Resources.planFirstBeforeLaunch, stopped.details.at(-1)?.text);
    Assert.areEqual(0, host.adapter.plannedSessions.length);
    Assert.areEqual("false,true", host.adapter.requests.filter(t => !t.isolated)
      .map(t => String(t.prompt.startsWith(Resources.formatStoppedCommands([Resources.formatStoppedCommand("Wait long", command.id)])))).join());
  }

  @TestMethod
  public async tellsTheProviderToPlanInTheSessionOfAReplyWhosePlanFirstTurnedOnAfterItsLastCheckButBeforeItsSessionWasKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const providerId = await ReplyTurnsTests.sharingProviderAsync(host);
    const chat = await host.createChatAsync();
    const runTurn = host.adapter.runTurn.bind(host.adapter);
    host.adapter.runTurn = async (request, listener, signal) => {
      if (!request.isolated) {
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
        await host.engine.planFirstAsync(chat.id);
      }
      return await runTurn(request, listener, signal);
    };

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "first", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), providerId));
    await host.engine.waitForIdle();

    const reply = await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id);
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", false, true, "search")]), JSON.stringify(ReplyTurnsTests.launchesOf(host.adapter.requests)));
    Assert.areEqual(JSON.stringify([[reply.provenance?.nativeSessionId]]), JSON.stringify(host.adapter.plannedSessions));
  }

  @TestMethod
  public async startsPlanFirstAndReadOnlyRepliesOnProvidersThatCantTurnTheirOwnServersOffTrustingTheirPlanOrReadOnlyMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const stuck = new FakeProviderAdapter("stuck", false, false, null, "it always runs them");
    stuck.modeIds = ["ask", "plan"];
    stuck.readOnlyModes = ["plan"];
    stuck.planMode = "plan";
    stuck.listOwnMcpServers = () => Promise.resolve([new OwnMcpServer("files", OwnMcpServerState.Enabled)]);
    const reader = new FakeProviderAdapter("reader", false, false, null, "it always runs them");
    reader.modeIds = ["ask", "read"];
    reader.readOnlyModes = ["read"];
    const planning = await host.createChatAsync();
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(planning.id, true));
    const reading = await host.createChatAsync();
    const replies: MessageSendResult[] = [];

    for (const adapter of [stuck, reader]) {
      host.registry.register(adapter);
      const kind = adapter.descriptor.id;
      const provider = await host.createProviderAsync(kind, kind);
      for (const chat of adapter === stuck ? [planning, reading] : [reading]) {
        const send = await host.askAsync(new MessageSendParams(chat.id, kind, null, null),
          new RequestedSettings(kind, null, null, null, chat === planning ? "ask" : Listed.at(adapter.modeIds, 1)), provider.id);
        replies.push(await host.engine.sendAsync(send));
        await host.engine.waitForIdle();
      }
    }

    const texts = await Promise.all(replies.map(async t => (await ReplyTurnsTests.messageAsync(host, Listed.at(t.replies, 0).id)).details
      .filter(u => u.kind === DetailKind.Note).map(u => u.text).join()));
    Assert.areEqual(JSON.stringify(["", "", ""]), JSON.stringify(texts));
    Assert.areEqual(JSON.stringify([new LaunchSeen("ask", true, false, ""), new LaunchSeen("plan", false, false, ""),
      new LaunchSeen("read", false, false, "")]),
      JSON.stringify(ReplyTurnsTests.launchesOf([...stuck.requests, ...reader.requests])));
  }

  @TestMethod
  @TestData(AuthStatus.LoggedOut, AuthStatus.LoggedOut)
  @TestData(AuthStatus.LoggedIn, AuthStatus.Expired)
  public async saysARefusedSignInOnceInItsOwnWordsAndNotesItOnTheProvider(found: AuthStatus, noted: AuthStatus): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    host.adapter.signInCheck = new SignInCheck(found, null, null, null);
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "Codex isn't signed in.";
    host.adapter.action = ReplyAction.SignIn;

    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "go", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    await host.until("the noted sign-in", async () => (await host.providers.findAsync(provider.id))?.authStatus === noted);
    const errors = (await ReplyTurnsTests.messageAsync(host, Listed.at(sent.replies, 0).id)).details.filter(t => t.kind === DetailKind.Error);

    Assert.areEqual(JSON.stringify([["Codex isn't signed in.", { action: ReplyAction.SignIn }]]), JSON.stringify(errors.map(t => [t.text, t.payload])));
    Assert.areEqual(1, host.adapter.checkedProviders.length);
  }

  @TestMethod
  public async failsAWaitingReplyWhoseProviderIsDisabledBeforeItStartsAndLetsTheRunningOneFinish(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
    };

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana @Ben go", null, null, [], [ana.id, ben.id]));
    await host.engine.waitForIdle();
    const replies = await Promise.all(result.replies.map(t => ReplyTurnsTests.messageAsync(host, t.id)));
    const running = Listed.at(replies, 0);
    const waiting = Listed.at(replies, 1);

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual([ana.id, ben.id].join(), [running, waiting].map(t => t.teammateId).join());
    Assert.areEqual(MessageStatus.Completed, running.status);
    Assert.areEqual(MessageStatus.Failed, waiting.status);
    Assert.areEqual(`${DetailKind.Error} ${Resources.formatProviderDisabled("Work")}`, waiting.details.map(t => `${t.kind} ${t.text}`).join());
    const updates = host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .filter(t => t.id === waiting.id);
    Assert.areEqual(MessageStatus.Failed, updates.at(-1)?.status);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  private static async sharingProviderAsync(host: CoreHost): Promise<string> {
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.planMode = "plan";
    host.adapter.sharedServerUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    return provider.id;
  }

  private static launchesOf(requests: readonly TurnRequest[]): readonly LaunchSeen[] {
    return requests.filter(t => !t.isolated)
      .map(t => new LaunchSeen(t.requested.mode, t.requested.planFirst, t.provider?.ownMcpServers === true, t.sharedServers.map(u => u.name).join()));
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const found = await host.messages.findAsync(id);
    Assert.isNotNull(found);
    return found;
  }

  private static async memberAsync(host: CoreHost, chatId: string, teammateId: string): Promise<ChatMember> {
    const found = await host.chats.findMemberAsync(new ChatMemberParams(chatId, teammateId));
    Assert.isNotNull(found);
    return found;
  }

  private static provenanceOf(message: Message): Provenance {
    const provenance = message.provenance;
    Assert.isNotNull(provenance);
    return provenance;
  }
}

class LaunchSeen {
  public readonly mode: string | null;
  public readonly planFirst: boolean;
  public readonly ownServers: boolean;
  public readonly sharedServers: string;

  public constructor(mode: string | null, planFirst: boolean, ownServers: boolean, sharedServers: string) {
    this.mode = mode;
    this.planFirst = planFirst;
    this.ownServers = ownServers;
    this.sharedServers = sharedServers;
  }
}
