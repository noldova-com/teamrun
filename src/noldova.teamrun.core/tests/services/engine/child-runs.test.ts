/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, renameSync, rmdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  AnswerLimit,
  ApprovalAsk,
  ApprovalNotDeniableException,
  type CommandAsk,
  InstructionsService,
  type ITurnListener,
  LeftWork,
  QuestionAsk,
  Resources,
  SharedMcpFailure,
  SharedMcpFailureKind,
  SignInCheck,
  TaskEnd,
  TaskStart,
  TurnDetail,
  TurnOutcome,
  type TurnRequest,
  TurnResult,
  TurnWake,
  UsageLimit
} from "@noldova/teamrun.core";
import {
  HiddenRequest,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  type Approval,
  AuthStatus,
  BackgroundTask,
  BackgroundTaskIdParams,
  BackgroundTaskStatus,
  CommandStartParams,
  type Chat,
  ChatIdParams,
  ChatMemberModeParams,
  ChatMemberParams,
  ChatMemberSettings,
  ChatMemberSettingsParams,
  ChatPlanFirstParams,
  ChatRewindParams,
  type ChatStoppedReply,
  DetailKind,
  ErrorCode,
  EventName,
  Harness,
  InstructionEditParams,
  InstructionKey,
  type Message,
  MessageAuthor,
  MessageIdParams,
  MessageListParams,
  MessageSendParams,
  type MessageSendResult,
  MessageStatus,
  MethodName,
  ObservedSettings,
  OwnMcpServer,
  OwnMcpServerState,
  PermissionPayload,
  PermissionRisk,
  PlanWindow,
  PlanWindowName,
  type Project,
  ProjectOpenParams,
  ProviderEnabledParams,
  ProviderIdentity,
  ProviderIdParams,
  QuestionAnswer,
  QuestionOption,
  ReplyPlan,
  ReplyUsage,
  Request,
  RequestedSettings,
  SenderEnvironment,
  SharedMcpProviderSetParams,
  SharedMcpServerDefinition,
  SharedMcpTransport,
  SubAgent,
  SubAgentStartParams,
  SubAgentStatus,
  SubAgentStopParams,
  SubAgentWaitParams,
  type SubAgentWaitResult,
  type Teammate,
  TeammateCreateParams,
  TeammateFallback,
  TeammateIdParams,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ChildRunsTests {
  private static readonly HEADED_CHECK: string = "You are @Helper, a teammate in this TeamRun chat. What was said before:\n\nUser: Check";


  @TestMethod
  public async wakesTheStarterWithTheExitCodeAndLastLinesOfACommandThatEndsAfterItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Thanks."]];
    const started = ChildRunsTests.startOnce(host, "npm test", "Run the tests");

    const sent = await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    Assert.isDefined(command);
    const before = [await ChildRunsTests.statesAsync(host), (await ChildRunsTests.chatAsync(host, chat.id)).length].join();
    const lines = Array.from({ length: 25 }, (_, index) => `line ${index + 1} ${"x".repeat(120)}`);
    command.write(`${lines.join("\r\n")}\r\n\r\n`);
    command.end(1);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const [, reply, wake, woken] = await ChildRunsTests.chatAsync(host, chat.id);
    const [first] = started;
    const [task] = await host.tasks.listAsync(new ChatIdParams(chat.id));
    const [asked, wakeRequest] = host.adapter.requests;
    const [sentReply] = sent.replies;
    Assert.isDefined(reply);
    Assert.isDefined(wake);
    Assert.isDefined(woken);
    Assert.isDefined(first);
    Assert.isDefined(task);
    Assert.isDefined(asked);
    Assert.isDefined(wakeRequest);
    Assert.isDefined(sentReply);
    const text = `Your background command "Run the tests" (${first.id}) exited with code 1. Its last lines:\n…${lines.slice(-20).join("\n").slice(-2000)}`;
    Assert.areEqual("Waiting,2", before);
    Assert.areEqual(JSON.stringify(["npm test", realpathSync(asked.workingDirectory), "fake", BackgroundTaskStatus.Running, sentReply.id, reply.id]),
      JSON.stringify([command.command, command.directory, first.kind, first.status, first.messageId, sentReply.id]));
    Assert.areEqual(JSON.stringify([chat.id, null, "TeamRun", text]),
      JSON.stringify([wake.sender?.chatId, wake.sender?.teammateId, wake.sender?.name, wake.details[0]?.text]));
    Assert.areEqual(JSON.stringify([wake.id, MessageStatus.Completed]), JSON.stringify([woken.inReplyTo, woken.status]));
    Assert.isFalse(woken.isChatStarted);
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes"));
    Assert.areEqual(JSON.stringify({ source: "chatWake", wakeId: row?.readString("id"), wakeSourceMessageId: reply.id,
      wakeTask: { kind: "command", name: "Run the tests", ending: "exited with code 1", text: `…${lines.slice(-20).join("\n").slice(-2000)}` },
      ...AnswerLimit.none.kept, wakeReplyId: woken.id }),
      JSON.stringify(wake.details[0]?.payload));
    Assert.isTrue(wakeRequest.prompt.includes(`From TeamRun: ${text}`), wakeRequest.prompt);
    Assert.areEqual(JSON.stringify([first.id, BackgroundTaskStatus.Failed, 1]), JSON.stringify([task.id, task.status, task.exitCode]));
    Assert.isTrue((await host.tasks.readAsync(new BackgroundTaskIdParams(task.id))).output?.endsWith(`${lines.at(-1)}\r\n\r\n`) ?? false);
    Assert.areEqual("Delivered", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async wakesAtTheTurnsEndForACommandThatEndedDuringItBySignalWithNoOutput(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Thanks."]];
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (started.length > 0 || Object.isNull(token))
        return;
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm run build", "Build")));
      host.commands.started[0]?.end(null, "SIGKILL");
      await host.until("the failed task", async () => (await host.tasks.listAsync(new ChatIdParams(chat.id)))[0]?.status === BackgroundTaskStatus.Failed);
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const [, , wake, woken] = await ChildRunsTests.chatAsync(host, chat.id);
    const [first] = started;
    const [task] = await host.tasks.listAsync(new ChatIdParams(chat.id));
    Assert.isDefined(wake);
    Assert.isDefined(woken);
    Assert.isDefined(first);
    Assert.isDefined(task);
    Assert.areEqual(`Your background command "Build" (${first.id}) was ended by SIGKILL, with no output.`, wake.details[0]?.text);
    Assert.areEqual(wake.id, woken.inReplyTo);
    Assert.isNull(task.exitCode);
    Assert.areEqual("Build", task.description);
    Assert.areEqual("Delivered", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async quotesWhyACommandCouldntRunWithItsShortOutputWhole(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Thanks."]];
    const started = ChildRunsTests.startOnce(host, "make", "Make");

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    Assert.isDefined(command);
    command.write("oops\n");
    command.end(null, null, "spawn sh ENOENT");
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    const [, , wake] = await ChildRunsTests.chatAsync(host, chat.id);
    const [first] = started;
    Assert.isDefined(wake);
    Assert.isDefined(first);
    Assert.areEqual(`Your background command "Make" (${first.id}) couldn't run: spawn sh ENOENT. Its last lines:\noops`, wake.details[0]?.text);
  }

  @TestMethod
  public async wakesNoOneForACommandStoppedFromItsTaskAfterItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    const started = ChildRunsTests.startOnce(host, "npm run dev", "Serve");

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [first] = started;
    Assert.isDefined(first);
    const stopped = await host.tasks.stop(new BackgroundTaskIdParams(first.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped, [1]]), JSON.stringify([stopped.status, host.commands.started.map(t => t.stops)]));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await ChildRunsTests.chatAsync(host, chat.id)).length);
    Assert.areEqual("Undeliverable", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async startsNoCommandWhoseTaskIsStoppedBeforeItsLastChecksAndEndsTheTaskStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    const stops: Promise<BackgroundTask>[] = [];
    using _stopper = host.events.subscribe({
      onEvent: event => {
        if (event.name !== EventName.BackgroundTaskUpdated || stops.length > 0)
          return;
        const task = BackgroundTask.fromJson(event.payload);
        if (task.status === BackgroundTaskStatus.Running)
          stops.push(host.tasks.stop(new BackgroundTaskIdParams(task.id)));
      }
    });
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(ChildRunsTests.tokenOf(request), "npm run dev",
        "Serve")), ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [stopping] = stops;
    Assert.isDefined(stopping);
    await stopping;

    Assert.areEqual(JSON.stringify([`${ErrorCode.Conflict} ${Resources.commandStoppedBeforeStart}`]), JSON.stringify(refusals));
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(String.empty, await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async stopsTheCommandsOfAStoppedTurnAndWakesNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm run dev", "Serve")));
      host.commands.started[0]?.end(0);
      await host.until("the completed task", async () => (await host.tasks.listAsync(new ChatIdParams(chat.id))).some(t => t.status === BackgroundTaskStatus.Completed));
    };

    const sent = await ChildRunsTests.sendToAsync(host, chat.id);
    await host.until("both commands", () => started.length === 2, host.runs());
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    const statuses = (await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status).sort().join();
    Assert.areEqual(`${BackgroundTaskStatus.Completed},${BackgroundTaskStatus.Stopped}`, statuses);
    Assert.areEqual("0,1", host.commands.started.map(t => t.stops).join());
    Assert.areEqual(String.empty, await ChildRunsTests.statesAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesACommandFromAnEndedTurnPastTheChatsLimitOrWithNoStarter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    const tokens: string[] = [];
    const refusals: ServiceException[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      tokens.push(token);
      for (const index of [1, 2, 3, 4])
        await host.engine.startCommandAsync(new CommandStartParams(token, `npm run job${index}`, `Job ${index}`));
      refusals.push(await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm run job5", "Job 5")), ServiceException));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [token] = tokens;
    Assert.isDefined(token);
    const ended = await host.dispatcher.dispatch(new Request("r1", MethodName.CommandStart, new CommandStartParams(token, "npm test", "Test").toJson()));
    await using bare = await CoreHost.createAsync(false, false, undefined, undefined, undefined, null, false);
    const other = await bare.createChatAsync();
    bare.adapter.holdTurn = async request => {
      const bareToken = ChildRunsTests.tokenOf(request);
      refusals.push(await Assert.throwsAsync(() => bare.engine.startCommandAsync(new CommandStartParams(bareToken, "npm test", "Test")), ServiceException));
    };
    await ChildRunsTests.sendToAsync(bare, other.id);
    await bare.engine.waitForIdle();

    Assert.areEqual(4, host.commands.started.length);
    Assert.areEqual(JSON.stringify([
      [ErrorCode.Conflict, "This chat already runs 4 background commands; wait for one to end, or stop one, first."],
      [ErrorCode.Unavailable, "Background commands can't run here, since TeamRun has no way to start a program."]
    ]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info?.name);
  }

  @TestMethod
  public async stopsTheCommandsOfADeletedChatAndWakesNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    ChildRunsTests.startOnce(host, "npm run dev", "Serve");

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const before = await ChildRunsTests.statesAsync(host);
    const deleted = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));
    await host.engine.waitForIdle();

    Assert.isFalse(deleted.hasErrors);
    Assert.areEqual("Waiting", before);
    Assert.areEqual("1", host.commands.started.map(t => t.stops).join());
    Assert.areEqual(String.empty, await ChildRunsTests.statesAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async notesInsteadOfWakingWhenTheTeammateThatStartedTheCommandLeftTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", "Ada's role", (await host.providerOfAsync()).id, Harness.Provider, null, null));
    host.adapter.turnTexts = [["Started."]];
    const started = ChildRunsTests.startOnce(host, "npm test", "Test");

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada test it", null, null, [], [ada.id]));
    await host.engine.waitForIdle();
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, ada.id));
    const [command] = host.commands.started;
    Assert.isDefined(command);
    command.end(0);
    await host.until("the settled wake", async () => await ChildRunsTests.statesAsync(host) === "Undeliverable");
    await host.engine.waitForIdle();

    const wake = (await ChildRunsTests.chatAsync(host, chat.id)).at(-1);
    const [first] = started;
    Assert.isDefined(wake);
    Assert.isDefined(first);
    Assert.areEqual(JSON.stringify([`Your background command "Test" (${first.id}) exited with code 0, with no output.`,
      "This chat wasn't woken: the teammate that asked for it is no longer in this chat."]), JSON.stringify(wake.details.map(t => t.text)));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual("Undeliverable", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async refusesACommandItsShellCantRunAsWrittenWithTheStartersReasonStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    host.commands.refusal = "cmd.exe runs one line.";
    const refusals: ServiceException[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      refusals.push(await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm ci\nnpm test", "Test")), ServiceException));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[ErrorCode.InvalidParams, "cmd.exe runs one line."]]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(String.empty, await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async refusesACommandForAChatTheTasksHaveForgottenStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."]];
    const refusals: ServiceException[] = [];
    host.adapter.holdTurn = async request => {
      host.tasks.forget([chat.id]);
      const token = ChildRunsTests.tokenOf(request);
      refusals.push(await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")), ServiceException));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[ErrorCode.NotFound, [chat.id]]]), JSON.stringify(refusals.map(t => [t.info.name, t.info.arguments])));
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(String.empty, await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async notesACommandWakeThatARestartLostAndStopsRunningCommandsAtShutdown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const lost = await host.createChatAsync(project);
    const running = await host.createChatAsync(project);
    host.adapter.turnTexts = [["Asked."]];
    const asked = await ChildRunsTests.sendToAsync(host, lost.id);
    await host.engine.waitForIdle();
    const [reply] = asked.replies;
    Assert.isDefined(reply);
    const json = { id: "w1", kind: "Command", chatId: lost.id, sourceMessageId: reply.id, watchedChatId: lost.id, watchedIds: ["cmd-1"],
      state: "Waiting", text: null, hop: null, createdAt: "t" };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      ["w1", lost.id, "Waiting", JSON.stringify(json)]));
    const view = { kind: "command", name: "Serve the docs", ending: null, text: null };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      ["w2", lost.id, "Waiting", JSON.stringify({ ...json, id: "w2", watchedIds: ["cmd-2"], view })]));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = true;
    ChildRunsTests.startOnce(host, "npm run dev", "Serve");
    await ChildRunsTests.sendToAsync(host, running.id);
    await host.until("the started command", () => host.commands.started.length === 1, host.runs());
    await host.engine.shutdown();

    const woken = (await ChildRunsTests.chatAsync(host, lost.id)).slice(-2);
    Assert.areEqual(JSON.stringify(["cmd-1", "cmd-2"].map(t => `TeamRun restarted before your background command ${t} ended, so it was stopped and this chat wasn't woken by it.`)),
      JSON.stringify(woken.map(t => t.details[0]?.text)));
    Assert.areEqual(JSON.stringify([{ source: "chatWake", wakeId: "w1", wakeSourceMessageId: reply.id, ...AnswerLimit.none.kept },
      { source: "chatWake", wakeId: "w2", wakeSourceMessageId: reply.id, wakeTask: view, wakeEnd: "lost", ...AnswerLimit.none.kept }]),
      JSON.stringify(woken.map(t => t.details[0]?.payload)));
    Assert.areEqual("1", host.commands.started.map(t => t.stops).join());
    Assert.areEqual("Undeliverable,Undeliverable", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async tellsOnlyTheTeammatesNextTurnInTheChatWhichOfItsCommandsThePersonStoppedAndOnlyOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", "Ada's role", (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (started.length === 0 && !Object.isNull(token))
        started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "sleep 600", "Wait long")),
          await host.engine.startCommandAsync(new CommandStartParams(token, "sleep 900", "Wait longer")));
    };
    const send = async (text: string, teammate: string | null): Promise<void> => {
      await host.engine.sendAsync(Object.isNull(teammate) ? await host.askAsync(new MessageSendParams(chat.id, text, null, null),
        new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)
        : new MessageSendParams(chat.id, text, null, null, [], [teammate]));
      await host.engine.waitForIdle();
    };

    await send("@Ada wait", ada.id);
    const [stopped, running] = started;
    Assert.isDefined(stopped);
    Assert.isDefined(running);
    await host.tasks.stop(new BackgroundTaskIdParams(stopped.id));
    await host.engine.waitForIdle();
    await send("Go", null);
    await send("@Ada /compact", ada.id);
    await send("@Ada /review", ada.id);
    await send("@Ada what now", ada.id);
    await send("@Ada and now", ada.id);

    const note = `${Resources.formatStoppedCommands([Resources.formatStoppedCommand("Wait long", stopped.id)])}${Resources.transcriptSeparator}`;
    Assert.areEqual("From TeamRun: since your last turn here, the person stopped this background command of yours, so it no longer runs and won't wake this chat:\n"
      + `- "Wait long" (${stopped.id})\n\n`, note);
    Assert.areEqual("false,false,false,false,true,false", host.adapter.requests.map(t => String(t.prompt.startsWith(note) && t.freshPrompt?.startsWith(note) === true)).join(","));
    Assert.areEqual("false,false,false,false,true,false", host.adapter.requests.map(t => String(t.prompt.includes("the person stopped"))).join(","));
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes(running.id)));
    Assert.areEqual("false,false,true,false,false,false", host.adapter.requests.map(t => String(t.compacts)).join(","));
    Assert.areEqual("null,null,/compact,/review,null,null", host.adapter.requests.map(t => String(t.command)).join(","));
  }

  @TestMethod
  public async tellsTheNextTurnWhichCommandsTheRepliesStopStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")),
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm run dev", "Serve")));
    };

    const sent = await ChildRunsTests.sendToAsync(host, chat.id);
    await host.until("both commands", () => started.length === 2, host.runs());
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    host.adapter.holdTurn = null;
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    const [test, serve] = started;
    Assert.isDefined(test);
    Assert.isDefined(serve);
    const lines = (text: string | undefined): string => (text ?? String.empty).split(Resources.lineSeparator).sort().join(Resources.lineSeparator);
    Assert.areEqual(lines(Resources.formatStoppedCommands([Resources.formatStoppedCommand("Test", test.id), Resources.formatStoppedCommand("Serve", serve.id)])),
      lines(host.adapter.requests[1]?.prompt.split(Resources.transcriptSeparator)[0]));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async tellsTheTurnAfterOneThatFailedWhichCommandsThePersonStoppedOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const started = ChildRunsTests.startOnce(host, "npm run dev", "Serve");

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [first] = started;
    Assert.isDefined(first);
    await host.tasks.stop(new BackgroundTaskIdParams(first.id));
    host.adapter.failBeforeStart = true;
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    host.adapter.failBeforeStart = false;
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    const note = Resources.formatStoppedCommands([Resources.formatStoppedCommand("Serve", first.id)]);
    Assert.areEqual("false,true,true,false", host.adapter.requests.map(t => String(t.prompt.startsWith(note))).join(","));
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Failed, MessageStatus.Completed, MessageStatus.Completed].join(),
      (await ChildRunsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.Provider).map(t => t.status).join());
  }

  @TestMethod
  public async tellsTheNextTurnOfACommandStillEndingAfterItsStopAndNotTheOneAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const started = ChildRunsTests.startOnce(host, "npm run dev", "Serve");

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [first] = started;
    const [command] = host.commands.started;
    Assert.isDefined(first);
    Assert.isDefined(command);
    command.endsOnStop = false;
    const stopping = host.tasks.stop(new BackgroundTaskIdParams(first.id));
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const ended = Promise.withResolvers<BackgroundTask>();
    using _ender = host.events.subscribe({
      onEvent: event => {
        if (event.name !== EventName.BackgroundTaskUpdated)
          return;
        const task = BackgroundTask.fromJson(event.payload);
        if (task.id === first.id && !task.isRunning)
          ended.resolve(task);
      }
    });
    command.end(null, "SIGKILL");
    await stopping;
    const stopped = await ended.promise;
    await host.engine.waitForIdle();
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    const note = Resources.formatStoppedCommands([Resources.formatStoppedCommand("Serve", first.id)]);
    Assert.areEqual("false,true,false", host.adapter.requests.map(t => String(t.prompt.startsWith(note))).join(","));
    Assert.areEqual(BackgroundTaskStatus.Stopped, stopped.status);
    Assert.areEqual("Undeliverable", await ChildRunsTests.statesAsync(host));
  }

  @TestMethod
  public async tellsATeammateThatLeftTheChatAndCameBackNothingItsStopsBeforeLeaving(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", "Ada's role", (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const started = ChildRunsTests.startOnce(host, "npm test", "Test");
    const member = new ChatMemberParams(chat.id, ada.id);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada test it", null, null, [], [ada.id]));
    await host.engine.waitForIdle();
    const [first] = started;
    Assert.isDefined(first);
    await host.tasks.stop(new BackgroundTaskIdParams(first.id));
    const removed = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatRemoveMember, member.toJson()));
    const added = await host.dispatcher.dispatch(new Request("r2", MethodName.ChatAddMember, member.toJson()));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada again", null, null, [], [ada.id]));
    await host.engine.waitForIdle();

    Assert.isFalse(removed.hasErrors);
    Assert.isFalse(added.hasErrors);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes("the person stopped")));
  }

  @TestMethod
  public async wakesForACommandThatEndsWhileTheEndedTurnAddsItsHelpersWake(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["default", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.explorerMode = "plan";
    const chat = await host.createChatAsync();
    const explorer = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      if (request.prompt === "Look.")
        return explorer.promise;
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token) || request !== host.adapter.requests[0])
        return undefined;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find it", "Look."));
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm run dev", "Serve"));
      await host.adapter.requested(2);
      return undefined;
    };
    const statusOfAsync = async (): Promise<BackgroundTaskStatus | null> =>
      (await host.tasks.listAsync(new ChatIdParams(chat.id))).find(t => t.command === "npm run dev")?.status ?? null;
    const statesAsync = async (): Promise<string> =>
      (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY rowid"))).map(t => t.readString("state")).join();
    const connection = host.context.database.connection;
    const executeAsync = connection.executeAsync.bind(connection);
    const added: string[] = [];
    connection.executeAsync = async query => {
      if (added.length === 0 && query.text.startsWith("INSERT INTO chatWakes")) {
        added.push(query.text);
        host.commands.started[0]?.end(0);
        await host.until("the command's end", async () => ![null, BackgroundTaskStatus.Running].includes(await statusOfAsync()));
      }
      return executeAsync(query);
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const whileExplorerRuns = await statesAsync();
    explorer.resolve();
    await host.until("the explorer's wake", async () => (await statesAsync()).split(",").every(t => t === "Delivered"));
    await host.engine.waitForIdle();

    Assert.areEqual(1, added.length);
    Assert.areEqual(1, host.commands.started.length);
    Assert.areEqual("Waiting,Delivered", whileExplorerRuns);
    Assert.areEqual("Delivered,Delivered", await statesAsync());
    Assert.areEqual(4, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesACommandWhoseTurnIsStoppedWhileItsFolderIsFoundStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const refusals: ServiceException[] = [];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const findAsync = host.chats.findAsync.bind(host.chats);
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      host.chats.findAsync = async (id, transaction) => {
        if (stops.length === 0)
          stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
        return findAsync(id, transaction);
      };
      refusals.push(await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")), ServiceException));
      host.chats.findAsync = findAsync;
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    await Promise.all(stops);

    Assert.areEqual(JSON.stringify([[ErrorCode.Unauthorized, Resources.senderTurnEnded]]), JSON.stringify(refusals.map(t => [t.info.name, t.message])));
    Assert.areEqual(1, stops.length);
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(0, (await host.tasks.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async stopsTheTaskOfACommandWhoseTurnIsStoppedWhileTheTaskStartsAndStartsNoCommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const refusals: ServiceException[] = [];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const startAsync = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = async (chatId, messageId, kind, start, teammateId) => {
      stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
      return startAsync(chatId, messageId, kind, start, teammateId);
    };
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      refusals.push(await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")), ServiceException));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    await Promise.all(stops);

    Assert.areEqual(JSON.stringify([[ErrorCode.Unauthorized, Resources.senderTurnEnded]]), JSON.stringify(refusals.map(t => [t.info.name, t.message])));
    Assert.areEqual(1, stops.length);
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
  }

  @TestMethod
  public async listsWhatABackgroundCommandLeftUntilItsChatIsDeletedAndWakesOnlyForTheCommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Done."]];
    ChildRunsTests.startOnce(host, "npm start", "Serve");
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    Assert.isDefined(command);
    const ended = Promise.withResolvers<boolean>();
    let stops = 0;
    const left = new LeftWork(ended.promise, () => {
      stops++;
      ended.resolve(true);
      return Promise.resolve([]);
    }, write => write("listening"));
    const tasksAsync = (): ReturnType<CoreHost["tasks"]["listAsync"]> => host.tasks.listAsync(new ChatIdParams(chat.id));

    command.end(0, null, null, left);
    await host.until("the row of what the command left", async () => (await tasksAsync()).some(t => t.isLeft));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const listed = await tasksAsync();
    const first = listed.find(t => !t.isLeft);
    const second = listed.find(t => t.isLeft);
    Assert.isDefined(first);
    Assert.isDefined(second);
    const outputAsync = async (): Promise<string | null> => (await host.tasks.readAsync(new BackgroundTaskIdParams(second.id))).output;
    await host.until("the output of what the command left", async () => await outputAsync() !== String.empty);
    const output = await outputAsync();
    const requests = host.adapter.requests.length;
    const deleted = await host.dispatcher.dispatch(new Request("r1", MethodName.ChatDelete, new ChatIdParams(chat.id).toJson()));

    Assert.areEqual(JSON.stringify([[false, BackgroundTaskStatus.Completed], [true, BackgroundTaskStatus.Running]]),
      JSON.stringify([first, second].map(t => [t.isLeft, t.status])));
    Assert.areEqual(JSON.stringify([first.command, first.description, first.startedAt, "listening"]),
      JSON.stringify([second.command, second.description, second.startedAt, output]));
    Assert.isFalse(deleted.hasErrors, JSON.stringify(deleted.toJson()));
    Assert.areEqual(2, requests);
    Assert.areEqual(1, stops);
  }

  @TestMethod
  public async logsWhenTheRowOfWhatACommandLeftCantBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Done."]];
    const started = ChildRunsTests.startOnce(host, "npm start", "Serve");
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    const [first] = started;
    Assert.isDefined(command);
    Assert.isDefined(first);
    const failure = new Error("The disk is full.");
    const line = Resources.formatBackgroundTaskNotSaved(first.id, Resources.formatFailureKind(failure));
    host.tasks.startAsync = () => Promise.reject(failure);

    command.end(0, null, null, new LeftWork(Promise.resolve(true), () => Promise.resolve([]), () => undefined));

    await host.until("the logged row", () => host.log.lines.includes(line));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async logsACommandWhoseEndCantBeSavedAndKeepsTheEngineRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.turnTexts = [["Started."], ["Done."]];
    const started = ChildRunsTests.startOnce(host, "npm test", "Test");
    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    const [first] = started;
    Assert.isDefined(command);
    Assert.isDefined(first);
    const failure = new Error("The disk is full.");
    const endAsync = host.tasks.endAsync.bind(host.tasks);
    host.tasks.endAsync = () => Promise.reject(failure);
    const line = Resources.formatBackgroundTaskNotSaved(first.id, Resources.formatFailureKind(failure));

    command.end(0);
    await host.until("the logged end", () => host.log.lines.includes(line));
    host.tasks.endAsync = endAsync;
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.log.lines.filter(t => t === line).length, host.log.lines.join("\n"));
    Assert.areEqual("Waiting", await ChildRunsTests.statesAsync(host));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async closesTheSessionOfASubAgentWithItsParentChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const closed: string[] = [];
    host.adapter.closeSessions = ids => ChildRunsTests.record(closed, "fake", ids);
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    const chat = await host.createChatAsync();
    await ChildRunsTests.replyAsync(host, chat.id, "fake");
    const reply = await ChildRunsTests.sessionsOfAsync(host, chat.id, "fake");

    await ChildRunsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    const [kind, ids] = closed.join(";").split(" ");
    Assert.areEqual(JSON.stringify([2, "fake", [reply, "session-2"].sort()]), JSON.stringify([host.adapter.requests.length, kind, ids?.split(",").sort()]));
  }

  @TestMethod
  public async closesTheSessionOfASubAgentThatEndsAfterItsChatIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const closed: string[] = [];
    const both = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.adapter.closeSessions = async ids => {
      await ChildRunsTests.record(closed, "fake", ids);
      if (closed.length === 2)
        both.resolve();
    };
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        await release.promise;
      else
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
    };
    const chat = await host.createChatAsync();
    await ChildRunsTests.replyAsync(host, chat.id, "fake");
    const reply = await ChildRunsTests.sessionsOfAsync(host, chat.id, "fake");
    await ChildRunsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    release.resolve();
    await both.promise;

    Assert.areEqual(JSON.stringify([`fake ${reply}`, "fake session-2"]), JSON.stringify(closed));
  }

  private static readonly allow: ApprovalOption = new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);
  private static readonly allowForSession: ApprovalOption = new ApprovalOption("acceptForSession", "Allow for this session", ApprovalOutcome.Approved,
    ApprovalScope.Session);
  private static readonly deny: ApprovalOption = new ApprovalOption("decline", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);

  @TestMethod
  public async runsAHelperOnTheTurnsProviderAndModelUnderARowInItsReplyGivesItsLastMessageToTheWaitAndNeverWakesTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    host.adapter.turnTexts = [["Asked"], ["Looking", "All 12 pass."]];
    const results: [SubAgent, SubAgentWaitResult][] = [];
    const wakes: unknown[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        listener.onThinking();
        listener.onCompacting(true);
        await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", null, "cmd-1"));
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "12 passed", null, "out-1", "cmd-1"));
        await listener.onDetailAsync(new TurnDetail(DetailKind.Command, "npm test", { exitCode: 0 }, "cmd-1"));
        await listener.onDetailAsync(new TurnDetail(DetailKind.FileChange, "Wrote a.txt", null, null));
        await listener.onUsageAsync(new ReplyUsage(100, null, null, null));
        await listener.onUsageAsync(new ReplyUsage(null, 40, null, null));
        await listener.onPlanUsageAsync([], "2026-10-29T18:00:00.000Z");
        await listener.onPlanLeftAsync("fake-mode");
        wakes.push(await listener.onWakeAsync(new TurnWake("task-1", "npm start")));
        await listener.onSharedServerFailedAsync(new SharedMcpFailure("p-fake", "Work", "docs", SharedMcpFailureKind.Connection));
        return;
      }
      const started = await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      results.push([started, await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))]);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat, "fake-small");
    await host.engine.waitForIdle();

    const [result] = results;
    const child = host.adapter.requests[1];
    const stored = await host.messages.findAsync(reply.id);
    Assert.isDefined(result);
    Assert.isDefined(child);
    Assert.isNotNull(stored);
    const [started, waited] = result;
    const scratch = host.context.chatScratch.pathOf(chat.id);
    const row = stored.details.find(t => t.kind === DetailKind.SubAgent);
    Assert.isDefined(row);
    const under = stored.details.filter(t => t.parentSequence === row.sequence);
    const command = under.find(t => t.kind === DetailKind.Command);
    const [ended] = waited.ended;
    const [usage] = host.planUsage.list();
    Assert.isDefined(command);
    Assert.isDefined(ended);
    Assert.isDefined(usage);
    Assert.areEqual(JSON.stringify([Resources.helperType, "Check the tests", "fake-small", SubAgentStatus.Running, true, true, true]),
      JSON.stringify([started.type, started.description, started.model, started.status, started.isBackground, started.isTeamRun, SubAgent.fromJson(row.payload).isTeamRun]));
    Assert.areEqual(JSON.stringify([[[started.toolUseId, SubAgentStatus.Completed, "fake-large", 1, 40, "All 12 pass."]], []]), JSON.stringify([
      waited.ended.map(t => [t.toolUseId, t.status, t.model, t.toolUses, t.tokens, t.summary]), waited.running]));
    Assert.areEqual(JSON.stringify(ended.toJson()), JSON.stringify(row.payload));
    Assert.areEqual(JSON.stringify(["Note Looking", "Note All 12 pass.", "Command npm test", "FileChange Wrote a.txt"]),
      JSON.stringify(under.map(t => `${t.kind} ${t.text}`)));
    Assert.areEqual("12 passed", stored.details.filter(t => t.parentSequence === command.sequence).map(t => t.text).join());
    const failed = Resources.formatSharedMcpServerFailed(new SharedMcpFailure("p-fake", "Work", "docs", SharedMcpFailureKind.Connection));
    Assert.areEqual(JSON.stringify([[failed, null]]),
      JSON.stringify(stored.details.filter(t => t.text.includes("shared MCP server docs")).map(t => [t.text, t.parentSequence])));
    Assert.areEqual(JSON.stringify(["Run the tests.", Resources.formatSubAgentInstructions(null, scratch), {}, null, null, "fake-small", project.rootPath, scratch,
      join(host.context.dataDirectory, "memory", await host.answererAsync(chat.id)), true]),
      JSON.stringify([child.prompt, child.instructions, child.environment, child.tools, child.resumeNativeSessionId, child.requested.model,
        child.workingDirectory, child.scratchDirectory, child.memory?.ownFolder, child.memory?.followsTeammate]));
    Assert.areEqual("true,false", host.adapter.requests.slice(0, 2).map(t => String(t.delegates)).join(","));
    Assert.areEqual(JSON.stringify([[started.toolUseId, "Check the tests", BackgroundTaskStatus.Completed]]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => [t.subAgentId, t.command, t.status])));
    Assert.areEqual("2026-10-29T18:00:00.000Z", usage.readAt);
    Assert.areEqual("[null]", JSON.stringify(wakes));
  }

  @TestMethod
  public async keepsTheRunningHelpersRowAndRequestsWhenItsParentContinues(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Desktop app", "The window")], false, false, false);
    const chosen = new QuestionAnswer("platform", ["Desktop app"], null);
    const close = Promise.withResolvers<void>();
    const run = host.adapter.runTurn.bind(host.adapter);
    let replyId = String.empty;
    let waiting = -1;
    host.adapter.runTurn = async (request, listener, signal) => {
      const result = await run(request, listener, signal);
      if (request.requiresSession || Object.isNull(SenderEnvironment.read(request.environment)))
        return result;
      listener.onProgramExit?.(0, null);
      return new TurnResult(TurnOutcome.Failed, result.nativeSessionId, result.observed, "exit 0");
    };
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "Checking", null, "step"));
        await Promise.all([
          listener.onApprovalRequested(new ApprovalAsk("tool", ApprovalKind.Command, "exec", "Run npm test", null, [ChildRunsTests.allow])),
          listener.onQuestionsAsked(new QuestionAsk("ask", "AskUserQuestion", [question]))
        ]);
        await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "Checked after the restart", null, "step"));
      }
      else if (!request.requiresSession) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
        await close.promise;
      }
      else {
        const pending = await host.approvals.listPendingAsync(replyId);
        waiting = pending.length;
        for (const approval of pending)
          await host.engine.decideAsync(approval.kind === ApprovalKind.Question ? new ApprovalDecideParams(approval.id, Resources.answerOptionId, [chosen])
            : new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
      }
    };
    const reply = await ChildRunsTests.sendAsync(host, chat);
    replyId = reply.id;
    try {
      await host.until("both requests from the helper", async () => (await host.approvals.listPendingAsync(reply.id)).length === 2, host.runs());
    }
    finally {
      close.resolve();
    }
    await host.engine.waitForIdle();
    Assert.areEqual(2, waiting);
    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    const rows = stored.details.filter(t => t.kind === DetailKind.SubAgent);
    Assert.areEqual(1, rows.length);
    Assert.areEqual(SubAgentStatus.Completed, (await ChildRunsTests.rowOfAsync(host, reply)).status);
    const step = stored.details.find(t => t.text === "Checked after the restart");
    Assert.isDefined(step);
    Assert.isFalse(stored.details.some(t => t.text === "Checking"));
    Assert.areEqual(rows[0]?.sequence, step.parentSequence);
  }

  @TestMethod
  public async asksTheHelpersApprovalsAndQuestionsInTheParentsReplyNamingItsRow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const question = new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Desktop app", "The window")], false, false, false);
    const chosen = new QuestionAnswer("platform", ["Desktop app"], null);
    const answers: (string | readonly QuestionAnswer[] | null)[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
        return;
      }
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      await listener.onQuestionsPostedAsync(new QuestionAsk("item-1", "request_user_input_async", [question]));
      answers.push(...await Promise.all([
        listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run npm test", { command: "npm test" }, [ChildRunsTests.allow])),
        listener.onApprovalRequested(new ApprovalAsk("req-2", ApprovalKind.Command, "exec", "Run ls", null, [ChildRunsTests.allow])),
        listener.onQuestionsAsked(new QuestionAsk("req-3", "AskUserQuestion", [question])),
        listener.onQuestionsAsked(new QuestionAsk("req-4", "AskUserQuestion", [question], "Inner"))
      ]));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("four approvals", async () => (await host.approvals.listPendingAsync(reply.id)).length === 4, host.runs());
    const pending = await host.approvals.listPendingAsync(reply.id);
    for (const approval of pending)
      await host.engine.decideAsync(approval.kind === ApprovalKind.Question ? new ApprovalDecideParams(approval.id, Resources.answerOptionId, [chosen])
        : new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([{ subAgent: "Check the tests", command: "npm test" }, null, { subAgent: "Check the tests" }, { subAgent: "Inner" }]
      .map(t => JSON.stringify(t)).sort()), JSON.stringify(pending.map(t => JSON.stringify(t.payload)).sort()));
    Assert.areEqual(JSON.stringify(["accept", "accept", [chosen.toJson()], [chosen.toJson()]]),
      JSON.stringify(answers.map(t => Object.isString(t) || Object.isNull(t) ? t : t.map(u => u.toJson()))));
  }

  @TestMethod
  public async stopsAHelperThroughTheStopToolAndAnswersAStopOfAnEndedOneAsItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const stops: SubAgent[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."))).toolUseId;
      Assert.isNotNull(id);
      await host.adapter.requested(2);
      stops.push(await host.engine.stopSubAgent(new SubAgentStopParams(token, id)));
      stops.push(await host.engine.stopSubAgent(new SubAgentStopParams(token, id)));
      return undefined;
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped, SubAgentStatus.Stopped]), JSON.stringify(stops.map(t => t.status)));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
    Assert.areEqual(SubAgentStatus.Stopped, (await ChildRunsTests.rowOfAsync(host, reply)).status);
  }

  @TestMethod
  public async keepsAHelperRunningPastItsParentsTurnWithItsNestedRowsAndTasksAndStopsItFromTheCard(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const listeners: ITurnListener[] = [];
    host.adapter.outcomeOnAbort = TurnOutcome.Completed;
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
        return undefined;
      }
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      listeners.push(listener);
      return ChildRunsTests.abortOf(signal);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    await host.until("the held helper turn", () => listeners.length === 1, host.runs());
    const [listener] = listeners;
    Assert.isDefined(listener);
    await listener.onDetailAsync(new TurnDetail(DetailKind.SubAgent, "Inner", new SubAgent("inner", null, "Inner", null, SubAgentStatus.Running, false).toJson(), "inner"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Note, "Inside", null, null, "inner"));
    await listener.onTaskStartedAsync(new TaskStart("task-1", "npm run dev", () => Promise.resolve()));
    listener.onTaskOutput("task-1", "ready");
    await listener.onTaskEndedAsync(new TaskEnd("task-1", BackgroundTaskStatus.Ended, 0));
    await listener.onTaskStartedAsync(new TaskStart("task-2", "Inner", () => Promise.resolve(), "inner"));
    await listener.onTaskEndedAsync(new TaskEnd("task-2", BackgroundTaskStatus.Ended));
    const tasksAsync = (): ReturnType<CoreHost["tasks"]["listAsync"]> => host.tasks.listAsync(new ChatIdParams(chat.id));
    let leftStops = 0;
    await listener.onTaskStartedAsync(TaskStart.leftBy("task-3", "npm start", "2026-12-24T01:00:00.000Z", () => {
      leftStops++;
      return Promise.resolve();
    }));
    const helper = (await tasksAsync()).find(t => t.command === "Check the tests");
    Assert.isDefined(helper);
    await host.tasks.stop(new BackgroundTaskIdParams(helper.id));
    const left = (await tasksAsync()).find(t => t.isLeft);
    Assert.isDefined(left);
    listener.onTaskOutput("task-3:left", "up");
    await listener.onTaskEndedAsync(new TaskEnd("task-3:left", BackgroundTaskStatus.Ended));

    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    const row = stored.details.find(t => t.kind === DetailKind.SubAgent && t.text === "Check the tests");
    const inner = stored.details.find(t => t.text === "Inner");
    const inside = stored.details.find(t => t.text === "Inside");
    Assert.isDefined(row);
    Assert.isDefined(inner);
    Assert.isDefined(inside);
    const statusOfAsync = async (command: string): Promise<string> => {
      const task = (await tasksAsync()).find(t => t.command === command);
      Assert.isDefined(task);
      return `${task.subAgentId} ${task.status} ${(await host.tasks.readAsync(new BackgroundTaskIdParams(task.id))).output}`;
    };
    Assert.isNotNull(stored.endedAt);
    Assert.areEqual(row.sequence, inner.parentSequence);
    Assert.areEqual(inner.sequence, inside.parentSequence);
    Assert.areEqual(SubAgentStatus.Stopped, SubAgent.fromJson(row.payload).status);
    Assert.areEqual(JSON.stringify(["null Ended ready", `${helper.subAgentId}${Resources.subAgentItemSeparator}inner Ended `, `${helper.subAgentId} Stopped `]),
      JSON.stringify(await Promise.all(["npm run dev", "Inner", "Check the tests"].map(statusOfAsync))));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Running, "2026-12-24T01:00:00.000Z", 0]), JSON.stringify([left.status, left.startedAt, leftStops]));
    Assert.areEqual("null Ended up", await statusOfAsync("npm start"));
    await host.until("the undeliverable wake", async () => (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes"))).map(t => t.readString("state")).join() === "Undeliverable", host.runs());
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async stopsTheHelpersOfTheRepliesARewindRemovesOnly(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["default", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.explorerMode = "plan";
    const helpers: AbortSignal[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        helpers.push(signal);
        return ChildRunsTests.abortOf(signal);
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find it", "Look."));
      return undefined;
    };
    const chat = await host.createChatAsync();
    await ChildRunsTests.sendAsync(host, chat);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    await ChildRunsTests.sendAsync(host, chat);
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    const before = helpers.map(t => t.aborted).join(",");
    const [, target] = (await ChildRunsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.User);
    Assert.isDefined(target);

    await host.engine.rewindAsync(new ChatRewindParams(chat.id, target.id, false));
    const after = helpers.map(t => t.aborted).join(",");

    Assert.areEqual("false,false", before);
    Assert.areEqual("false,true", after);
    await host.engine.shutdown();
  }

  @TestMethod
  public async stopsAHelperWithItsParentsStopDuringTheTurnAfterItAndAtShutdown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    let holdsParent = true;
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      return holdsParent ? ChildRunsTests.abortOf(signal) : undefined;
    };

    const during = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(during.id));
    await host.until("the stopped sub-agent", async () => (await ChildRunsTests.rowOfAsync(host, during)).status === SubAgentStatus.Stopped, host.runs());
    holdsParent = false;
    const after = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.adapter.requested(4);
    await host.engine.waitForIdle();
    await host.engine.cancelAsync(new MessageIdParams(after.id));
    const afterStatus = (await ChildRunsTests.rowOfAsync(host, after)).status;
    const last = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.adapter.requested(6);
    await host.engine.waitForIdle();
    await host.engine.shutdown();

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped, SubAgentStatus.Stopped]), JSON.stringify([afterStatus, (await ChildRunsTests.rowOfAsync(host, last)).status]));
  }

  @TestMethod
  public async settlesAHelperWhoseEndRowFailsToWriteSoItsParentsStopAndShutdownReturnAndItsTaskEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const update = host.messages.updateAsync.bind(host.messages);
    let failures = 0;
    host.messages.updateAsync = async (message, transaction) => {
      if (failures > 0 && message.details.some(t => t.kind === DetailKind.SubAgent && SubAgent.fromJson(t.payload).status !== SubAgentStatus.Running)) {
        failures -= 1;
        throw new Error("The disk is full.");
      }
      await update(message, transaction);
    };
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token))
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      return ChildRunsTests.abortOf(signal);
    };
    const statusesAsync = async (chat: Chat): Promise<readonly BackgroundTaskStatus[]> =>
      (await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status);

    const stopped = await host.createChatAsync();
    const reply = await ChildRunsTests.sendAsync(host, stopped);
    await host.adapter.requested(2);
    failures = 1;
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    const left = failures;
    const shut = await host.createChatAsync();
    await ChildRunsTests.sendAsync(host, shut);
    await host.adapter.requested(4);
    failures = 1;
    await host.engine.shutdown();

    Assert.areEqual(JSON.stringify([0, 0, [BackgroundTaskStatus.Stopped], [BackgroundTaskStatus.Stopped]]),
      JSON.stringify([left, failures, await statusesAsync(stopped), await statusesAsync(shut)]));
  }

  @TestMethod
  public async endsACompletedHelperWhoseEndRowFailsToWriteAsCompletedWritingNoFailedRowAfter(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const update = host.messages.updateAsync.bind(host.messages);
    const ends: SubAgentStatus[] = [];
    host.messages.updateAsync = async (message, transaction) => {
      const row = message.details.find(t => t.kind === DetailKind.SubAgent);
      const status = Object.isUndefined(row) ? SubAgentStatus.Running : SubAgent.fromJson(row.payload).status;
      if (status !== SubAgentStatus.Running) {
        ends.push(status);
        if (ends.length === 1)
          throw new Error("The disk is full.");
      }
      await update(message, transaction);
    };
    const waits: SubAgentWaitResult[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50)));
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[SubAgentStatus.Completed], [[SubAgentStatus.Completed]], [BackgroundTaskStatus.Completed]]), JSON.stringify([[...new Set(ends)],
      waits.map(t => t.ended.map(u => u.status)), (await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)]));
  }

  @TestMethod
  public async logsAHelperWhoseEndRowFailsToWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const failure = new Error("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    let failures = 1;
    host.messages.updateAsync = async (message, transaction) => {
      if (failures > 0 && message.details.some(t => t.kind === DetailKind.SubAgent && SubAgent.fromJson(t.payload).status !== SubAgentStatus.Running)) {
        failures -= 1;
        throw failure;
      }
      await update(message, transaction);
    };
    const ids: (string | null)[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      ids.push((await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."))).toolUseId);
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    const [id] = ids;
    Assert.isDefined(id);
    Assert.isNotNull(id);
    const line = Resources.formatSubAgentNotSaved(id, Resources.formatFailureKind(failure));
    await host.until("the logged end", () => host.log.lines.includes(line));

    Assert.areEqual(JSON.stringify([0, [line]]), JSON.stringify([failures, host.log.lines.filter(t => t.includes(id))]));
  }

  @TestMethod
  public async logsAQueuedHelperWhoseStopFailsAtItsParentsStopAndAtShutdownAndStillStopsTheCommandsAfterIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const failure = new Error("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    const updateHeld = host.messages.updateHeldAsync.bind(host.messages);
    const failed = new Set<string>();
    const failOnce = (message: Message): void => {
      if (failed.has(message.id)
        || !message.details.some(t => t.kind === DetailKind.SubAgent && t.text === "Queued" && SubAgent.fromJson(t.payload).status !== SubAgentStatus.Running))
        return;
      failed.add(message.id);
      throw failure;
    };
    host.messages.updateAsync = async (message, transaction) => {
      failOnce(message);
      await update(message, transaction);
    };
    host.messages.updateHeldAsync = async (message, held, isStreamed) => {
      failOnce(message);
      return await updateHeld(message, held, isStreamed);
    };
    const queued: string[] = [];
    const firstQueued = Promise.withResolvers<void>();
    const secondQueued = Promise.withResolvers<void>();
    let holdsParent = true;
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm start", "Serve"));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Running", "Running."));
      const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Queued", "Queued."))).toolUseId;
      Assert.isNotNull(id);
      queued.push(id);
      (queued.length === 1 ? firstQueued : secondQueued).resolve();
      return holdsParent ? ChildRunsTests.abortOf(signal) : undefined;
    };
    const lineOf = (id: string | undefined): string => Resources.formatSubAgentNotStopped(id ?? String.empty, Resources.formatFailureKind(failure));

    const reply = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await firstQueued.promise;
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.until("the logged stop", () => host.log.lines.includes(lineOf(queued[0])));
    holdsParent = false;
    await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await secondQueued.promise;
    await host.engine.waitForIdle();
    await host.engine.shutdown();

    Assert.areEqual(JSON.stringify([[lineOf(queued[0])], [lineOf(queued[1])], [1, 1]]), JSON.stringify([host.log.lines.filter(t => t.includes(queued[0] ?? "-")),
      host.log.lines.filter(t => t.includes(queued[1] ?? "-")), host.commands.started.map(t => t.stops)]));
  }

  @TestMethod
  public async endsTheTaskOfAHelperStoppedWhileItsRowIsStillBeingWrittenOnlyAfterItsStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const update = host.messages.updateAsync.bind(host.messages);
    const startTask = host.tasks.startAsync.bind(host.tasks);
    const endTask = host.tasks.endAsync.bind(host.tasks);
    const reached = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const ended = Promise.withResolvers<void>();
    const calls: string[] = [];
    const starts: Promise<SubAgent>[] = [];
    let armed = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (armed && message.details.some(t => t.kind === DetailKind.SubAgent)) {
        armed = false;
        reached.resolve();
        await released.promise;
      }
      await update(message, transaction);
    };
    host.tasks.startAsync = (chatId, messageId, kind, start, teammateId) => {
      calls.push("start");
      return startTask(chatId, messageId, kind, start, teammateId);
    };
    host.tasks.endAsync = (messageId, end) => {
      calls.push("end");
      ended.resolve();
      return endTask(messageId, end);
    };
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      armed = true;
      starts.push(host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests.")));
      await ChildRunsTests.abortOf(signal);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await reached.promise;
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    released.resolve();
    await Promise.all(starts);
    await ended.promise;

    Assert.areEqual("start,end", calls.join());
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
    Assert.areEqual(SubAgentStatus.Stopped, (await ChildRunsTests.rowOfAsync(host, reply)).status);
  }

  @TestMethod
  public async refusesAHelperAskedForAfterItsRepliesStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const refusals: string[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await ChildRunsTests.abortOf(signal);
      refusals.push((await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Late", "Late.")), ServiceException)).info.name);
    };

    const reply = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.adapter.requested(1);
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([ErrorCode.Unauthorized]), JSON.stringify(refusals));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesAHelperWhoseRepliesStopWhileItIsPrepared(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const refusals: ServiceException[] = [];
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const findAsync = host.chats.findAsync.bind(host.chats);
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      host.chats.findAsync = async (id, transaction) => {
        if (stops.length === 0)
          stops.push(host.engine.cancelChatAsync(new ChatIdParams(chat.id)));
        return findAsync(id, transaction);
      };
      refusals.push(await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Late", "Late.")), ServiceException));
      host.chats.findAsync = findAsync;
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    await Promise.all(stops);

    Assert.areEqual(JSON.stringify([[ErrorCode.Unauthorized, Resources.senderTurnEnded]]), JSON.stringify(refusals.map(t => [t.info.name, t.message])));
    Assert.areEqual(1, stops.length);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(0, (await host.tasks.listAsync(new ChatIdParams(chat.id))).length);
    Assert.areEqual(String.empty, (await host.messages.findAsync(reply.id))?.details.filter(t => t.kind === DetailKind.SubAgent).map(t => t.text).join() ?? null);
  }

  @TestMethod
  public async marksAHelperFailedWithItsReasonStoppedWhenItEndsInterruptedOrStoppedAndCutsALongResult(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await new InstructionsService(host.context, host.events).editAsync(new InstructionEditParams(InstructionKey.SubAgentResultCut, "[{count} left out]"));
    const chat = await host.createChatAsync();
    const waits: SubAgentWaitResult[] = [];
    host.adapter.turnTexts = [[], [], [], ["x".repeat(Resources.subAgentResultLimit + 5)], [], [], []];
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        if (request.prompt !== "Throw once stopped.")
          return;
        await ChildRunsTests.abortOf(signal);
        throw new Error("Killed");
      }
      const runAsync = async (brief: string): Promise<void> => {
        const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", brief, brief))).toolUseId;
        Assert.isNotNull(id);
        if (brief === "Throw once stopped.") {
          await host.adapter.requested(7);
          await host.engine.stopSubAgent(new SubAgentStopParams(token, id));
        }
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [id], 50));
      };
      host.adapter.outcome = TurnOutcome.Failed;
      host.adapter.error = "Tests broke";
      await runAsync("Fail with a result.");
      host.adapter.outcome = TurnOutcome.Interrupted;
      host.adapter.error = null;
      await runAsync("End interrupted.");
      host.adapter.outcome = TurnOutcome.Completed;
      await runAsync("Say a lot.");
      host.adapter.failWith = new Error("No session");
      await runAsync("Throw before working.");
      host.adapter.failWith = "Lost";
      await runAsync("Throw a string.");
      host.adapter.failWith = null;
      await runAsync("Throw once stopped.");
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 0)));
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    const [waited] = waits;
    Assert.isDefined(waited);
    Assert.areEqual(JSON.stringify([
      ["Fail with a result.", SubAgentStatus.Failed, "Tests broke"], ["End interrupted.", SubAgentStatus.Stopped, null],
      ["Say a lot.", SubAgentStatus.Completed, `${"x".repeat(Resources.subAgentResultLimit)}\n\n[5 left out]`],
      ["Throw before working.", SubAgentStatus.Failed, "No session"], ["Throw a string.", SubAgentStatus.Failed, "Lost"],
      ["Throw once stopped.", SubAgentStatus.Stopped, "Killed"]
    ]), JSON.stringify(waited.ended.map(t => [t.description, t.status, t.summary])));
    const listed = await host.tasks.listAsync(new ChatIdParams(chat.id));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Failed, BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Completed]),
      JSON.stringify(["Fail with a result.", "End interrupted.", "Say a lot."].map(t => listed.find(u => u.command === t)?.status ?? null)));
  }

  @TestMethod
  public async waitsForTheNamedHelpersOnlyUntilItsTimeAndRefusesAnEndedTurnAnotherAgentAFifthHelperAndAnotherRepliesHelper(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tokens: string[] = [];
    const ids: string[] = [];
    const refusals: string[] = [];
    const waits: SubAgentWaitResult[] = [];
    const unavailable: ServiceException[] = [];
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return held.promise;
      tokens.push(token);
      if (tokens.length === 2)
        return held.promise;
      for (const description of ["Helper 1", "Helper 2", "Helper 3", "Helper 4"]) {
        const id: string | null = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", description, "Wait."))).toolUseId;
        Assert.isNotNull(id);
        ids.push(id);
      }
      const [first, second] = ids;
      Assert.isDefined(first);
      Assert.isDefined(second);
      unavailable.push(await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find it", "Look.")), ServiceException));
      for (const agent of ["helper", "reviewer"])
        refusals.push((await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, agent, "Helper 5", "Wait.")), ServiceException)).info.name);
      await host.until("the second turn", () => tokens.length === 2, host.runs());
      const other = tokens[1];
      Assert.isDefined(other);
      refusals.push((await Assert.throwsAsync(() => host.engine.waitSubAgents(new SubAgentWaitParams(other, [first], 0)),
        ServiceException)).info.name);
      refusals.push((await Assert.throwsAsync(() => host.engine.stopSubAgent(new SubAgentStopParams(other, first)), ServiceException)).info.name);
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [first, second], 0)));
      held.resolve();
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [first], 50)));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.engine.waitForIdle();
    const [endedToken] = tokens;
    Assert.isDefined(endedToken);
    const ended = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(endedToken, "helper", "Late", "Late.")), ServiceException);
    const endedWait = await Assert.throwsAsync(() => host.engine.waitSubAgents(new SubAgentWaitParams(endedToken, [], 0)), ServiceException);

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, ErrorCode.InvalidParams, ErrorCode.NotFound, ErrorCode.NotFound]), JSON.stringify(refusals));
    const [refused] = unavailable;
    Assert.isDefined(refused);
    Assert.areEqual(JSON.stringify([ErrorCode.InvalidParams, Resources.formatExplorerUnavailable("Fake provider", null)]),
      JSON.stringify([refused.info.name, refused.message]));
    Assert.areEqual(JSON.stringify([[[], 2], [[SubAgentStatus.Completed], 0]]), JSON.stringify(waits.map(t => [t.ended.map(u => u.status), t.running.length])));
    Assert.areEqual(JSON.stringify([ErrorCode.Unauthorized, ErrorCode.Unauthorized]), JSON.stringify([ended.info.name, endedWait.info.name]));
  }

  @TestMethod
  public async refusesEverySubAgentOnAProviderThatCantTurnItsOwnSubAgentsOffStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.explorerMode = "plan";
    host.adapter.subAgentUnavailable = "It can't turn its own sub-agents off.";
    const refusals: ServiceException[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      for (const agent of ["helper", "explorer"])
        refusals.push(await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, agent, "Find it", "Look.")),
          ServiceException));
    };

    await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.engine.waitForIdle();

    const refused = [ErrorCode.Unavailable, Resources.formatSubAgentOnProviderUnavailable("Fake provider", "It can't turn its own sub-agents off.")];
    Assert.areEqual(JSON.stringify([refused, refused]), JSON.stringify(refusals.map(t => [t.info.name, t.message])));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesATeammateByWhetherItsOwnProviderCanTurnItsSubAgentsOffAndStartsItWithoutThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.subAgentUnavailable = "It can't turn its own sub-agents off.";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await ChildRunsTests.memberAsync(host, chat, "Eve", "auto");
    const rows: SubAgent[] = [];
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
      other.subAgentUnavailable = "It can't either.";
      const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Eve")),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.message}`);
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "auto", null, SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([`${ErrorCode.Unavailable} ${Resources.formatSubAgentOnProviderUnavailable("Fake provider", "It can't either.")}`]),
      JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([["Fix it.", false]]), JSON.stringify(other.requests.map(t => [t.prompt, t.delegates])));
  }

  @TestMethod
  public async refusesAnExplorerWithTheReasonItsProviderGives(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.explorerUnavailable = "It can't promise read-only.";
    const refusals: ServiceException[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token))
        refusals.push(await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find it", "Look.")), ServiceException));
    };

    await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[ErrorCode.InvalidParams, Resources.formatExplorerUnavailable("Fake provider", "It can't promise read-only.")]]),
      JSON.stringify(refusals.map(t => [t.info.name, t.message])));
  }

  @TestMethod
  public async runsAnExplorerAtOnceInItsProvidersReadOnlyModeWithNoSharedServersAndDeniesEveryApprovalItAsksWithANote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folders: (string | null)[] = [];
    host.adapter.sharedServerUnavailable = (_server, _provider, folder) => {
      folders.push(folder);
      return null;
    };
    host.adapter.modeIds = ["default", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.explorerMode = "plan";
    const deny = new ApprovalOption("decline", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const chat = await host.createChatAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    const answers: string[] = [];
    const types: (string | null)[] = [];
    const waits: SubAgentWaitResult[] = [];
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (!Object.isNull(token)) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Write the fix", "Fix it."));
        types.push((await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find the cause", "Look."))).type);
        waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50)));
        held.resolve();
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
        return;
      }
      if (request.prompt === "Fix it.")
        return held.promise;
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      answers.push(await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null, [ChildRunsTests.allow, deny])));
      answers.push((await Assert.throwsAsync(() => listener.onApprovalRequested(new ApprovalAsk("req-2", ApprovalKind.FileChange, "edit", "Edit a.txt", null,
        [ChildRunsTests.allow])), ApprovalNotDeniableException)).message);
      return undefined;
    };

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const [reply] = sent.replies;
    const [parent] = host.adapter.requests;
    const [waited] = waits;
    const [explorer, helper] = ["Look.", "Fix it."].map(t => host.adapter.requests.find(u => u.prompt === t));
    Assert.isDefined(reply);
    Assert.isDefined(parent);
    Assert.isDefined(waited);
    Assert.isDefined(explorer);
    Assert.isDefined(helper);
    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    const row = stored.details.find(t => t.kind === DetailKind.SubAgent && t.text === "Find the cause");
    Assert.isDefined(row);
    Assert.areEqual(JSON.stringify([Resources.explorerType]), JSON.stringify(types));
    Assert.areEqual(JSON.stringify([["plan", ""], [parent.requested.mode, "search"]]),
      JSON.stringify([explorer, helper].map(t => [t.requested.mode, t.sharedServers.map(u => u.name).join()])));
    Assert.areEqual("true,false,false", [parent, explorer, helper].map(t => String(t.delegates)).join(","));
    Assert.areEqual(JSON.stringify([parent.workingDirectory, helper.workingDirectory]), JSON.stringify(folders));
    Assert.areEqual(JSON.stringify([[["Find the cause", SubAgentStatus.Completed]], 1]),
      JSON.stringify([waited.ended.map(t => [t.description, t.status]), waited.running.length]));
    Assert.areEqual(JSON.stringify([deny.id, Resources.formatExplorerDenied("Edit a.txt")]), JSON.stringify(answers));
    Assert.areEqual(JSON.stringify(["Working", Resources.formatExplorerDenied("Run rm a.txt")]),
      JSON.stringify(stored.details.filter(t => t.parentSequence === row.sequence && t.kind === DetailKind.Note).map(t => t.text)));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(stored.id)).length);
  }

  @TestMethod
  public async startsTheHelpersOfAReadOnlyTurnAndEveryExplorerWithNoSharedServersAndTheirProvidersOwnOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["default", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.explorerMode = "plan";
    host.adapter.sharedServerUnavailable = () => null;
    const provider = await host.createProviderAsync();
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    const chat = await host.createChatAsync();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      const mode = String(request.requested.mode);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check", `Check in ${mode}.`));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find", `Look in ${mode}.`));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };

    for (const mode of ["default", "plan"]) {
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, mode, null, null),
        new RequestedSettings("fake", null, null, null, mode), provider.id));
      await host.engine.waitForIdle();
    }

    Assert.isTrue(provider.ownMcpServers);
    Assert.areEqual(JSON.stringify([["Check in default.", "default", true, "search"], ["Check in plan.", "plan", false, ""], ["Look in default.", "plan", false, ""],
      ["Look in plan.", "plan", false, ""]]),
    JSON.stringify(host.adapter.requests.filter(t => /^(?:Check|Look) in /u.test(t.prompt)).toSorted((a, b) => a.prompt.localeCompare(b.prompt))
      .map(t => [t.prompt, t.requested.mode, t.provider?.ownMcpServers, t.sharedServers.map(u => u.name).join()])));
  }

  @TestMethod
  public async startsAnExplorerInThePlanModeOfAProviderThatCantTurnItsOwnServersOffTrustingThatModeWithNoSharedServers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const stuck = new FakeProviderAdapter("stuck", false, false, null, "it always runs them");
    stuck.modeIds = ["ask", "plan"];
    stuck.planMode = "plan";
    stuck.explorerMode = "plan";
    stuck.listOwnMcpServers = () => Promise.resolve([new OwnMcpServer("files", OwnMcpServerState.Enabled)]);
    host.registry.register(stuck);
    const provider = await host.createProviderAsync("stuck", "Stuck");
    const chat = await host.createChatAsync();
    stuck.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find", "Look."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "ask", null, null),
      new RequestedSettings("stuck", null, null, null, "ask"), provider.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Look.", "plan", 0]]),
      JSON.stringify(stuck.requests.filter(t => t.prompt === "Look.").map(t => [t.prompt, t.requested.mode, t.sharedServers.length])));
  }

  @TestMethod
  public async runsOneHelperAtATimeInAFolderWhileAnotherFoldersRunsAndStopsAQueuedOneBeforeItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const tokens: string[] = [];
    const seen: string[][] = [];
    const waits: SubAgentWaitResult[] = [];
    const stopped: SubAgent[] = [];
    const held = Promise.withResolvers<void>();
    const helpers = (): string[] => host.adapter.requests.map(t => t.prompt).filter(t => t.endsWith("."));
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "First." ? held.promise : undefined;
      tokens.push(token);
      if (tokens.length === 2) {
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Elsewhere", "Elsewhere."));
        await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
        return undefined;
      }
      const ids: string[] = [];
      for (const description of ["First", "Second", "Third"]) {
        const id: string | null = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", description, `${description}.`))).toolUseId;
        Assert.isNotNull(id);
        ids.push(id);
      }
      const [first, second, third] = ids;
      Assert.isDefined(first);
      Assert.isDefined(second);
      Assert.isDefined(third);
      stopped.push(await host.engine.stopSubAgent(new SubAgentStopParams(token, third)));
      await host.until("the helper elsewhere", () => helpers().includes("Elsewhere."), host.runs());
      seen.push(helpers());
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [first, second], 0)));
      held.resolve();
      waits.push(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [second], 50)));
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.until("the first turn", () => tokens.length === 1, host.runs());
    await ChildRunsTests.sendAsync(host, await host.createChatAsync(await host.openProjectAsync("beta")));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["First.", "Elsewhere."], ["First.", "Elsewhere.", "Second."]]), JSON.stringify([...seen, helpers()]));
    Assert.areEqual(JSON.stringify([["Third", SubAgentStatus.Stopped, null]]), JSON.stringify(stopped.map(t => [t.description, t.status, t.summary])));
    Assert.areEqual(JSON.stringify([[[], 2], [[SubAgentStatus.Completed], 0]]), JSON.stringify(waits.map(t => [t.ended.map(u => u.status), t.running.length])));
    Assert.areEqual(BackgroundTaskStatus.Stopped,
      (await host.tasks.listAsync(new ChatIdParams(chat.id))).find(t => t.command === "Third")?.status ?? null);
  }

  @TestMethod
  public async runsOneHelperAtATimeForTwoProjectsWhosePathsReachOneFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = join(host.directory.path, "alpha");
    mkdirSync(folder);
    const alias = await host.openProjectAsync("alias");
    rmdirSync(alias.rootPath);
    symlinkSync(folder, alias.rootPath, "junction");
    const tokens: string[] = [];
    const held = Promise.withResolvers<void>();
    const helpers = (): string[] => host.adapter.requests.map(t => t.prompt).filter(t => t.endsWith("."));
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "First." ? held.promise : undefined;
      tokens.push(token);
      const [description] = ["First", "Second", "Elsewhere"].slice(tokens.length - 1);
      Assert.isDefined(description);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", description, `${description}.`));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, await host.createChatAsync(await host.openProjectAsync("alpha")));
    await host.until("the first helper", () => helpers().includes("First."), host.runs());
    await ChildRunsTests.sendAsync(host, await host.createChatAsync(await host.openProjectAsync("alias")));
    await host.until("the second turn", () => tokens.length === 2, host.runs());
    await ChildRunsTests.sendAsync(host, await host.createChatAsync(await host.openProjectAsync("beta")));
    await host.until("the helper elsewhere", () => helpers().includes("Elsewhere."), host.runs());
    const seen = helpers();
    held.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["First.", "Elsewhere."], ["First.", "Elsewhere.", "Second."]]), JSON.stringify([seen, helpers()]));
  }

  @TestMethod
  public async wakesItsReplyForAHelperThatEndsWhileTheEndedTurnAddsTheWakeOfAnEarlierOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["default", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.explorerMode = "plan";
    const chat = await host.createChatAsync();
    const first = Promise.withResolvers<void>();
    const second = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      if (request.prompt === "First.")
        return first.promise;
      if (request.prompt === "Second.")
        return second.promise;
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token) || request !== host.adapter.requests[0])
        return undefined;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "First", "First."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Second", "Second."));
      await host.adapter.requested(3);
      return undefined;
    };
    const statusOfAsync = async (command: string): Promise<string | null> =>
      (await host.tasks.listAsync(new ChatIdParams(chat.id))).find(t => t.command === command)?.status ?? null;
    const statesAsync = async (): Promise<string> =>
      (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY rowid"))).map(t => t.readString("state")).join();
    const connection = host.context.database.connection;
    const executeAsync = connection.executeAsync.bind(connection);
    const added: string[] = [];
    connection.executeAsync = async query => {
      if (added.length === 0 && query.text.startsWith("INSERT INTO chatWakes")) {
        added.push(query.text);
        second.resolve();
        await host.until("the second helper's end", async () => await statusOfAsync("Second") === BackgroundTaskStatus.Completed);
      }
      return executeAsync(query);
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    const whileFirstRuns = await statesAsync();
    first.resolve();
    await host.until("the first helper's wake", async () => (await statesAsync()).split(",").every(t => t === "Delivered"));
    await host.engine.waitForIdle();

    Assert.areEqual(1, added.length);
    Assert.areEqual("Waiting,Delivered", whileFirstRuns);
    Assert.areEqual("Delivered,Delivered", await statesAsync());
    Assert.areEqual(5, host.adapter.requests.length);
  }

  @TestMethod
  public async runsATeammateInItsOwnModeOnItsProviderModelRoleAndMemoryWithNoToolsAndNamesItInItsRowAndApprovals(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", null);
    const started: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      started.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests.", " dana ")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run npm test",
        { command: "npm test", subAgent: "native task", subAgentTeammate: "Mallory" }, [ChildRunsTests.allow],
        false, new HiddenRequest("Run hidden", { command: null })));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat, "fake-small");
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    const pending = await host.approvals.listPendingAsync(reply.id);
    for (const approval of pending)
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    const ended = await host.approvals.findAsync(pending[0]?.id ?? String.empty);
    Assert.areEqual(JSON.stringify(["Run hidden", null, "Check the tests", "Dana"]), JSON.stringify([ended?.summary,
      ...["command", "subAgent", "subAgentTeammate"].map(t => JsonReader.fromValue(ended?.payload).toJson()[t])]));
    const row = started[0];
    const child = other.requests[0];
    Assert.isDefined(row);
    Assert.isDefined(child);
    Assert.isNotNull(child.memory);
    const scratch = host.context.chatScratch.pathOf(chat.id);
    Assert.areEqual(JSON.stringify(["Dana", "Dana", "default", null, "other-small"]), JSON.stringify([row.type, row.teammate, row.mode, row.cappedFrom, row.model]));
    Assert.areEqual(JSON.stringify(["other", "other-small", "default", Resources.formatSubAgentInstructions("Dana's role", scratch), {}, null,
      join(host.context.dataDirectory, "memory", dana.id)]), JSON.stringify([child.requested.kind, child.requested.model, child.requested.mode, child.instructions,
      child.environment, child.tools, child.memory.ownFolder]));
    Assert.areEqual(JSON.stringify([{ command: "npm test", nativeSubAgent: "native task", subAgent: "Check the tests", subAgentTeammate: "Dana",
      subAgentMode: "default" }]), JSON.stringify(pending.map(t => t.payload)));
    Assert.areEqual(JSON.stringify(["Dana", "default", null, SubAgentStatus.Completed]),
      JSON.stringify(ChildRunsTests.rowFields(await ChildRunsTests.rowOfAsync(host, reply))));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async runsATeammateOnItsOwnModelWhereItsOwnAccountDoesNotOfferTheChatsChoice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", null);
    await host.teammates.updateAsync(TeammateUpdateParams.of(dana.id, { sustain: true }));
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, dana.id, new ChatMemberSettings("spare-only", "high")));
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests.", "Dana"));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await ChildRunsTests.sendAsync(host, chat, "fake-small");
    await host.engine.waitForIdle();

    Assert.areEqual("other-small null", other.requests.map(t => `${t.requested.model} ${t.requested.effort}`).join());
  }

  @TestMethod
  public async capsATeammateWhoseModeIsAboveTheTurnsToItsProvidersHighestModeNotAboveItAndSaysSoInItsRowAndApprovals(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "bypass");
    await ChildRunsTests.memberAsync(host, chat, "Eve", "custom");
    other.modeIds = other.modeIds.filter(t => t !== "custom");
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Eve")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    other.holdTurn = async request => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      if (request.prompt === "Fix it.")
        await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null, [ChildRunsTests.allow]));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    const pending = await host.approvals.listPendingAsync(reply.id);
    for (const approval of pending)
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "default", "bypass", SubAgentStatus.Running],
      ["Eve", "default", Resources.formatHandOffModeUnlisted("custom"), SubAgentStatus.Running]]),
      JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([["Fix it.", "default"], ["Look.", "default"]]), JSON.stringify(other.requests.map(t => [t.prompt, t.requested.mode])));
    Assert.areEqual(JSON.stringify([{ subAgent: "Fix it", subAgentTeammate: "Dana", subAgentMode: "default", subAgentCappedFrom: "bypass" }]),
      JSON.stringify(pending.map(t => t.payload)));
  }

  @TestMethod
  public async startsATeammateInAReadOnlyModeWithNoSharedServersAndItsProvidersOwnOffAndOneThatEditsWithThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "bypass");
    other.explorerMode = "plan";
    other.sharedServerUnavailable = () => null;
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await ChildRunsTests.memberAsync(host, chat, "Ivy", "plan");
    const provider = (await host.providers.listAsync()).find(t => t.label === "Other");
    Assert.isDefined(provider);
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, provider.id, true));
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana"));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Ivy"));
      for (let ended = 0; ended < 2;)
        ended = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended.length;
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.isTrue(provider.ownMcpServers);
    Assert.areEqual(JSON.stringify([["Fix it.", "auto", true, "search"], ["Look.", "plan", false, ""]]),
      JSON.stringify(other.requests.toSorted((a, b) => a.prompt.localeCompare(b.prompt))
        .map(t => [t.prompt, t.requested.mode, t.provider?.ownMcpServers, t.sharedServers.map(u => u.name).join()])));
  }

  @TestMethod
  public async refusesAnUnknownOrAbsentTeammateItselfAnExplorerWithOneAProviderThatIsOffAndAModeNoneIsLowEnoughStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    other.modeIds = ["bypass", "auto"];
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await ChildRunsTests.memberAsync(host, chat, "Bob", "bypass");
    const carol = await ChildRunsTests.memberAsync(host, chat, "Carol", "bypass", "Off");
    await host.teammates.createAsync(new TeammateCreateParams("Dan", null, carol.providerId, Harness.Provider, null, null));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(carol.providerId, false));
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      for (const start of ChildRunsTests.refusedStarts) {
        const params = new SubAgentStartParams(token, start.agent, "Look", "Look.", start.teammate);
        const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(params), ServiceException);
        refusals.push(`${refused.info.name} ${refused.message}`);
      }
    };

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice look", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    const reply = sent.replies[0];
    Assert.isDefined(reply);
    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    Assert.areEqual(JSON.stringify([
      `${ErrorCode.NotFound} ${Resources.formatSubAgentTeammateNotFound("Zed")}`,
      `${ErrorCode.NotFound} ${Resources.formatSubAgentTeammateNotFound("Dan")}`,
      `${ErrorCode.InvalidParams} ${Resources.subAgentTeammateIsSelf}`,
      `${ErrorCode.InvalidParams} ${Resources.subAgentTeammateExplorer}`,
      `${ErrorCode.Unavailable} ${Resources.formatSubAgentTeammateUnavailable("Carol")}`,
      `${ErrorCode.InvalidParams} ${Resources.formatSubAgentModeTooHigh("Bob", "bypass", "ask")}`
    ]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([other.requests.length, stored.details.filter(t => t.kind === DetailKind.SubAgent).length]));
  }

  @TestMethod
  public async stopsATeammateSubAgentDuringItsRunThroughTheStopTool(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "default");
    const stops: SubAgent[] = [];
    const signals: AbortSignal[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests.", "Dana"))).toolUseId;
      Assert.isNotNull(id);
      await other.requested(1);
      stops.push(await host.engine.stopSubAgent(new SubAgentStopParams(token, id)));
    };
    other.holdTurn = (_request, signal) => {
      signals.push(signal);
      return ChildRunsTests.abortOf(signal);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    const stop = stops[0];
    const signal = signals[0];
    Assert.isDefined(stop);
    Assert.isDefined(signal);
    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped, "Dana", true, SubAgentStatus.Stopped]), JSON.stringify([stop.status, stop.teammate, signal.aborted,
      (await ChildRunsTests.rowOfAsync(host, reply)).status]));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
  }

  @TestMethod
  public async capsATeammateAPlainHelperAndAnExplorerToTheProviderAndModeItsTurnRunsInAfterASustainMoveToAnotherKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "bypass");
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "bypass");
    const work = await host.providerOfAsync();
    const created = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, work.id, Harness.Provider, null, null, null, "edits"));
    const bob = await host.teammates.updateAsync(TeammateUpdateParams.of(created.id,
      { sustain: true, fallbacks: [new TeammateFallback(dana.providerId, "other-small", null)] }));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    host.adapter.limits.set(work.id, new UsageLimit(new Date(ChildRunsTests.hour).toISOString()));
    other.explorerMode = "plan";
    const rows: SubAgent[] = [];
    other.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Tidy it", "Tidy it.")));
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Read it", "Read it.")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob fix", null, null, [], [bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "auto", "bypass", SubAgentStatus.Running], [null, null, null, SubAgentStatus.Running],
      [null, null, null, SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([]), JSON.stringify(host.adapter.requests.filter(t => t.prompt.endsWith("it.")).map(t => t.prompt)));
    Assert.areEqual(JSON.stringify([["Fix it.", "other", "Other", "auto"], ["Read it.", "other", "Other", "plan"], ["Tidy it.", "other", "Other", "auto"],
      ["fix", "other", "Other", "auto"]]),
      JSON.stringify(other.requests.map(t => [t.prompt.endsWith("it.") ? t.prompt : "fix", t.requested.kind, t.provider?.label ?? null, t.requested.mode])
        .sort()));
  }

  @TestMethod
  public async keepsTheCeilingATurnLaunchedWithWhenItsTeammatesModeIsRaisedDuringIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null, null, "ask"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "bypass" }, alice.providerId));
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    const [reply] = (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice fix", null, null, [], [alice.id]))).replies;
    await host.engine.waitForIdle();

    Assert.isDefined(reply);
    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    Assert.areEqual(JSON.stringify([[], [["Dana", "default", "auto", SubAgentStatus.Running]]]),
      JSON.stringify([stored.details.filter(t => t.kind === DetailKind.Error).map(t => t.text), rows.map(t => ChildRunsTests.rowFields(t))]));
    Assert.areEqual(JSON.stringify(["default"]), JSON.stringify(other.requests.map(t => t.requested.mode)));
  }

  @TestMethod
  public async treatsATurnInAModeItsProviderDoesntListAsReadOnlyRunningATeammateOnlyInItsEnforcedReadOnlyModeAndDenyingItsAsks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "default");
    const refusals: string[] = [];
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      const params = new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana");
      const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(params), ServiceException);
      refusals.push(`${refused.info.name} ${refused.message}`);
      other.explorerUnavailable = "its rules run commands outside its sandbox.";
      const explained = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(params), ServiceException);
      refusals.push(`${explained.info.name} ${explained.message}`);
      other.explorerMode = "plan";
      rows.push(await host.engine.startSubAgentAsync(params));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null,
        [ChildRunsTests.allow, ChildRunsTests.deny]));
    };

    const [reply] = (await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Fix", null, null),
      new RequestedSettings("fake", null, null, null, "gone"), (await host.providerOfAsync()).id))).replies;
    await host.engine.waitForIdle();

    Assert.isDefined(reply);
    Assert.areEqual(JSON.stringify([`${ErrorCode.InvalidParams} ${Resources.formatSubAgentTeammateReadOnly("Dana", other.descriptor.displayName, null)}`,
      `${ErrorCode.InvalidParams} ${Resources.formatSubAgentTeammateReadOnly("Dana", other.descriptor.displayName, "its rules run commands outside its sandbox.")}`]),
      JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([["Dana", "plan", "default", SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify(["plan"]), JSON.stringify(other.requests.map(t => t.requested.mode)));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatTeammateSubAgentDenied("Dana", "plan", "Run rm a.txt")));
  }

  @TestMethod
  public async startsATeammateThatOwesItsOwnPlanInThisChatPlanningInItsCappedMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    other.planMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const rows = ChildRunsTests.startsOn(host, host.adapter, "Dana");

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "default", "auto", SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([["default", true]]), JSON.stringify(other.requests.map(t => [t.requested.mode, t.requested.planFirst])));
  }

  @TestMethod
  public async checksAQueuedTeammateAgainJustBeforeItRunsSoATightenedModeATurnedOffProviderOrALeavingHolds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    other.explorerMode = "sandbox";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const eve = await ChildRunsTests.memberAsync(host, chat, "Eve", "auto");
    const finn = await ChildRunsTests.memberAsync(host, chat, "Finn", "auto", "Off");
    const gail = await ChildRunsTests.memberAsync(host, chat, "Gail", "auto");
    const release = Promise.withResolvers<void>();
    other.holdTurn = async request => {
      if (request.prompt === "Dana.")
        await release.promise;
    };
    const ended: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      for (const name of ChildRunsTests.queued)
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", name, `${name}.`, name));
      await other.requested(1);
      await host.teammates.updateAsync(TeammateUpdateParams.of(eve.id, { mode: "plan" }, eve.providerId));
      await host.providers.setEnabledAsync(new ProviderEnabledParams(finn.providerId, false));
      await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, gail.id));
      release.resolve();
      while (ended.length < ChildRunsTests.queued.length)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([
      ["Dana", "auto", null, SubAgentStatus.Completed],
      ["Eve", "sandbox", null, SubAgentStatus.Completed],
      ["Finn", "auto", null, SubAgentStatus.Failed, Resources.formatSubAgentTeammateUnavailable("Finn")],
      ["Gail", "auto", null, SubAgentStatus.Failed, Resources.formatSubAgentTeammateNotFound("Gail")]
    ]), JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description))
      .map(t => t.status === SubAgentStatus.Failed ? [...ChildRunsTests.rowFields(t), t.summary] : ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([["Dana.", "auto"], ["Eve.", "sandbox"]]), JSON.stringify(other.requests.map(t => [t.prompt, t.requested.mode])));
  }

  @TestMethod
  public async stopsEveryTeammateThatCouldChangeFilesWhenPlanFirstIsTurnedOnWithdrawingItsOpenApprovalAndKeepsOneThatOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await ChildRunsTests.memberAsync(host, chat, "Eve", "auto");
    await ChildRunsTests.memberAsync(host, chat, "Finn", "plan");
    const answers: string[] = [];
    other.holdTurn = async request => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      const ask = new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null, [ChildRunsTests.allow, ChildRunsTests.deny]);
      if (request.prompt === "Finn.")
        answers.push(await listener.onApprovalRequested(ask));
      else
        answers.push((await Assert.throwsAsync(() => listener.onApprovalRequested(ask), ServiceException)).info.name);
    };
    const ended: SubAgent[] = [];
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      for (const name of ["Dana", "Eve", "Finn"])
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", name, `${name}.`, name));
      await dropped.promise;
      while (ended.length < 3)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "auto", null, SubAgentStatus.Stopped], ["Eve", "auto", null, SubAgentStatus.Stopped],
      ["Finn", "plan", null, SubAgentStatus.Completed]]), JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description))
      .map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([["Dana.", "auto"], ["Finn.", "plan"]]), JSON.stringify(other.requests.map(t => [t.prompt, t.requested.mode])));
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, ChildRunsTests.deny.id]), JSON.stringify(answers));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Dana")));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Eve")));
    Assert.isFalse(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Finn")));
  }

  @TestMethod
  public async stopsARunningHelperThatCouldChangeFilesWhenPlanFirstIsTurnedOnWithdrawingItsOpenApproval(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const answers: string[] = [];
    const ended: SubAgent[] = [];
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        const ask = new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null, [ChildRunsTests.allow, ChildRunsTests.deny]);
        answers.push((await Assert.throwsAsync(() => listener.onApprovalRequested(ask), ServiceException)).info.name);
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      await dropped.promise;
      while (ended.length < 1)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(ended.map(t => t.status)));
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict]), JSON.stringify(answers));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async stopsAHelperBeforeItLaunchesWhenPlanFirstTurnsOnWhileItsSharedServersAreChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ended: SubAgent[] = [];
    ChildRunsTests.atSecondSelect(host, async () => {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      host.engine.restrict(chat.id);
    });
    const reply = await ChildRunsTests.helperRestrictedAsync(host, chat, ended);

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(ended.map(t => t.status)));
    Assert.areEqual(JSON.stringify([ChildRunsTests.HEADED_CHECK]), JSON.stringify(host.adapter.requests.map(t => t.prompt)));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async stopsAHelperBeforeItLaunchesWhenPlanFirstIsSavedButNotYetRaisedWhileItsSharedServersAreChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ended: SubAgent[] = [];
    ChildRunsTests.atSecondSelect(host, async () => {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    });
    const reply = await ChildRunsTests.helperRestrictedAsync(host, chat, ended);

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(ended.map(t => t.status)));
    Assert.areEqual(JSON.stringify([ChildRunsTests.HEADED_CHECK]), JSON.stringify(host.adapter.requests.map(t => t.prompt)));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async stopsAHelperRightBeforeItsProviderCallWhenPlanFirstTurnsOnAfterItsSettingsWereCheckedAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ended: SubAgent[] = [];
    let armed = false;
    ChildRunsTests.atSecondSelect(host, () => {
      armed = true;
      return Promise.resolve();
    });
    const read = host.context.instructionEdits.readTextsAsync.bind(host.context.instructionEdits);
    host.context.instructionEdits.readTextsAsync = async () => {
      if (armed) {
        armed = false;
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
        host.engine.restrict(chat.id);
      }
      return await read();
    };
    const reply = await ChildRunsTests.helperRestrictedAsync(host, chat, ended);

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(ended.map(t => t.status)));
    Assert.areEqual(JSON.stringify([ChildRunsTests.HEADED_CHECK]), JSON.stringify(host.adapter.requests.map(t => t.prompt)));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async stopsATeammateBeforeItLaunchesWhenPlanFirstIsSavedButNotYetRaisedWhileItsSharedServersAreChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    other.planMode = "plan";
    other.sharedServerUnavailable = () => null;
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    ChildRunsTests.atSecondSelect(host, async () => {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    });
    ChildRunsTests.startsOn(host, host.adapter, "Dana");

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    const row = await ChildRunsTests.rowOfAsync(host, reply);
    Assert.areEqual(SubAgentStatus.Stopped, row.status);
    Assert.areEqual(0, other.requests.length);
  }

  @TestMethod
  public async launchesAHelperAsItReadWhenAChangeWhileItsSharedServersAreChosenRestrictsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ended: SubAgent[] = [];
    ChildRunsTests.atSecondSelect(host, () => {
      host.engine.restrict(chat.id);
      return Promise.resolve();
    });
    await ChildRunsTests.helperRestrictedAsync(host, chat, ended);

    Assert.areEqual(JSON.stringify([SubAgentStatus.Completed]), JSON.stringify(ended.map(t => t.status)));
    Assert.areEqual(JSON.stringify(["Fix it.", ChildRunsTests.HEADED_CHECK]),
      JSON.stringify(host.adapter.requests.map(t => t.prompt).sort()));
  }

  @TestMethod
  public async stopsAQueuedHelperBeforeItLaunchesWhenPlanFirstIsTurnedOnAndKeepsAnExplorerRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    host.adapter.explorerMode = "plan";
    const chat = await host.createChatAsync();
    const ended: SubAgent[] = [];
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (request.prompt === "Look.")
        return dropped.promise;
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "First", "First."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Second", "Second."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "explorer", "Find it", "Look."));
      await host.adapter.requested(3);
      await dropped.promise;
      while (ended.length < 3)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
      return undefined;
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the running helpers", () => host.adapter.requests.length === 3, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Find it", SubAgentStatus.Completed], ["First", SubAgentStatus.Stopped], ["Second", SubAgentStatus.Stopped]]),
      JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description)).map(t => [t.description, t.status])));
    Assert.areEqual(JSON.stringify(["First.", "Look.", ChildRunsTests.HEADED_CHECK]), JSON.stringify(host.adapter.requests.map(t => t.prompt).sort()));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("First")));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Second")));
    Assert.isFalse(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Find it")));
  }

  @TestMethod
  public async stopsATeammateStillRunningAfterItsTurnEndedWhenPlanFirstIsTurnedOnForThatTurnsTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    other.holdTurn = (_request, signal) => ChildRunsTests.abortOf(signal);
    host.adapter.holdTurn = async request => {
      await host.engine.startSubAgentAsync(new SubAgentStartParams(ChildRunsTests.tokenOf(request), "helper", "Fix it", "Fix it.", "Dana"));
      await other.requested(1);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the ended turn", async () => await ChildRunsTests.statusAsync(host, reply.id) === MessageStatus.Completed, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.until("the stopped teammate", async () => (await ChildRunsTests.rowOfAsync(host, reply)).status === SubAgentStatus.Stopped, host.runs());
    await host.engine.waitForIdle();

    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async stopsAReadOnlyTeammateRaisedWhileQueuedWhenPlanFirstIsTurnedOnAfterItLaunches(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "plan");
    const busy = Promise.withResolvers<void>();
    const dropped = Promise.withResolvers<void>();
    const ended: SubAgent[] = [];
    other.holdTurn = (_request, signal) => ChildRunsTests.abortOf(signal);
    host.adapter.holdTurn = async request => {
      if (request.prompt === "Busy.")
        return busy.promise;
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Busy", "Busy."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Dana"));
      await host.teammates.updateAsync(TeammateUpdateParams.of(dana.id, { mode: "auto" }, dana.providerId));
      busy.resolve();
      await dropped.promise;
      while (ended.length < 2)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
      return undefined;
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the raised teammate", () => other.requests.length === 1, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Busy", SubAgentStatus.Completed], ["Look", SubAgentStatus.Stopped]]),
      JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description)).map(t => [t.description, t.status])));
    Assert.areEqual(JSON.stringify([["Look.", "auto"]]), JSON.stringify(other.requests.map(t => [t.prompt, t.requested.mode])));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Look")));
  }

  @TestMethod
  public async runsAQueuedReadOnlyTeammateUnderTheLowerCeilingOnceItsTurnPlansFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "plan");
    const queued = Promise.withResolvers<void>();
    const dropped = Promise.withResolvers<void>();
    const ended: SubAgent[] = [];
    host.adapter.holdTurn = async (request, signal) => {
      if (request.prompt === "Busy.")
        return ChildRunsTests.abortOf(signal);
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Busy", "Busy."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Dana"));
      await host.adapter.requested(2);
      queued.resolve();
      await dropped.promise;
      while (ended.length < 2)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, chat);
    await queued.promise;
    const before = other.requests.length;
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(0, before);
    Assert.areEqual(JSON.stringify([["Busy", SubAgentStatus.Stopped], ["Look", SubAgentStatus.Completed]]),
      JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description)).map(t => [t.description, t.status])));
    Assert.areEqual(JSON.stringify([["Look.", "plan"]]), JSON.stringify(other.requests.map(t => [t.prompt, t.requested.mode])));
  }

  @TestMethod
  public async stopsTheBackgroundCommandAHelperLeftRunningPastItsOwnEndWhenPlanFirstIsTurnedOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const stops: string[] = [];
    let returned = false;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        await listener.onTaskStartedAsync(new TaskStart("serve", "npm start", async () => {
          stops.push("serve");
          await listener.onTaskEndedAsync(new TaskEnd("serve", BackgroundTaskStatus.Stopped));
        }));
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Serve", "Serve."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
      returned = true;
      ChangeSignal.notify();
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the ended helper", () => returned, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.until("the stopped command", () => stops.length === 1, host.runs());
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["serve"]), JSON.stringify(stops));
    Assert.areEqual(SubAgentStatus.Completed, (await ChildRunsTests.rowOfAsync(host, reply)).status);
    Assert.isFalse(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Serve")));
  }

  @TestMethod
  public async notesABackgroundCommandOfAHelperThatRefusesToStopKeepsItAndStopsItWhenPlanFirstIsTurnedOnAgainUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const failure = new RangeError("The command is busy.");
    const stops: string[] = [];
    let returned = false;
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        await listener.onTaskStartedAsync(new TaskStart("serve", "npm start", async () => {
          stops.push("serve");
          if (stops.length < 3)
            throw failure;
          await listener.onTaskEndedAsync(new TaskEnd("serve", BackgroundTaskStatus.Stopped));
        }));
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Serve", "Serve."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
      returned = true;
      ChangeSignal.notify();
    };
    const note = Resources.formatSubAgentTaskNotStopped("Serve", "npm start", Resources.formatFailureKind(failure));
    const unsaved = new RangeError("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    let refused = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (!refused && message.details.some(t => t.text === note)) {
        refused = true;
        throw unsaved;
      }
      await update(message, transaction);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the ended helper", () => returned, host.runs());
    for (let tries = 1; tries <= 3; tries++) {
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, false));
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      await host.engine.planFirstAsync(chat.id);
      await host.until(`stop ${tries} of ${stops.length}`, () => stops.length === tries, host.runs());
      if (tries < 3)
        await host.until("the noted stop", async () => tries === 1 ? refused : await ChildRunsTests.notesAsync(host, reply, note), host.runs());
    }
    await host.engine.waitForIdle();
    await host.engine.planFirstAsync(chat.id);
    await host.engine.waitForIdle();

    const id = (await ChildRunsTests.rowOfAsync(host, reply)).toolUseId;
    Assert.isNotNull(id);
    Assert.areEqual(JSON.stringify(["serve", "serve", "serve"]), JSON.stringify(stops));
    const notStopped = Resources.formatSubAgentNotStopped(id, Resources.formatFailureKind(failure));
    Assert.areEqual(JSON.stringify([notStopped, Resources.formatSubAgentNoteNotSaved(id, Resources.formatFailureKind(unsaved)), notStopped]),
      JSON.stringify(host.log.lines.filter(t => t.includes(id))));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Completed, BackgroundTaskStatus.Stopped]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status).sort()));
  }

  @TestMethod
  @TestData("helper", "before, its turn running")
  @TestData("helper", "before, its turn ended")
  @TestData("helper", "after")
  @TestData("teammate", "before, its turn ended")
  @TestData("teammate", "after")
  public async stopsABackgroundCommandASubAgentReportsAfterItEndedWhenPlanFirstIsTurnedOnBeforeOrAfter(kind: string, when: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, kind === "helper" ? "edits" : "bypass");
    const helperAdapter = kind === "helper" ? host.adapter : other;
    helperAdapter.planMode = "plan";
    const chat = await host.createChatAsync();
    if (kind === "teammate")
      await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const late = Promise.withResolvers<ITurnListener>();
    const held = Promise.withResolvers<void>();
    let returned = false;
    helperAdapter.holdTurn = () => {
      const listener = helperAdapter.lastListener;
      Assert.isNotNull(listener);
      late.resolve(listener);
      return Promise.resolve();
    };
    const parentHold = host.adapter.holdTurn;
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        await parentHold?.(request, signal);
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Serve", "Serve.", kind === "teammate" ? "Dana" : null));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
      returned = true;
      ChangeSignal.notify();
      if (when === "before, its turn running")
        await held.promise;
    };
    const stops: string[] = [];

    await ChildRunsTests.sendAsync(host, chat);
    await host.until("the ended helper", () => returned, host.runs());
    if (when !== "before, its turn running")
      await host.engine.waitForIdle();
    const listener = await late.promise;
    const start = new TaskStart("late", "npm run dev", async () => {
      stops.push("late");
      await listener.onTaskEndedAsync(new TaskEnd("late", BackgroundTaskStatus.Stopped));
    });
    const later = new TaskStart("later", "npm run lint", async () => {
      stops.push("later");
      await listener.onTaskEndedAsync(new TaskEnd("later", BackgroundTaskStatus.Stopped));
    });
    if (when === "after")
      await listener.onTaskStartedAsync(start);
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    if (when !== "after")
      await listener.onTaskStartedAsync(start);
    await host.until("the late command's stop", () => stops.length === 1, host.runs());
    await listener.onTaskStartedAsync(later);
    await host.until("the later command's stop", () => stops.length === 2, host.runs());
    held.resolve();
    await host.engine.waitForIdle();
    const tasks = await host.tasks.listAsync(new ChatIdParams(chat.id));

    Assert.areEqual(JSON.stringify(["late", "later"]), JSON.stringify(stops));
    Assert.areEqual(JSON.stringify([["npm run dev", BackgroundTaskStatus.Stopped], ["npm run lint", BackgroundTaskStatus.Stopped]]),
      JSON.stringify(tasks.filter(t => t.command.startsWith("npm")).map(t => [t.command, t.status]).sort()));
    Assert.isFalse(tasks.some(t => t.status === BackgroundTaskStatus.Running));
  }

  @TestMethod
  public async stopsTheNextBackgroundCommandOfATeammateWhoseLastOneEndsAsTheNextStartsWhenPlanFirstIsTurnedOnUnderATurnThatCannotPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "bypass");
    other.planMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const late = Promise.withResolvers<ITurnListener>();
    other.holdTurn = () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      late.resolve(listener);
      return Promise.resolve();
    };
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Serve", "Serve.", "Dana"));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };
    const stops: string[] = [];

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    const listener = await late.promise;
    const first = new TaskStart("first", "npm run build", async () => {
      stops.push("first");
      await listener.onTaskEndedAsync(new TaskEnd("first", BackgroundTaskStatus.Stopped));
    });
    const next = new TaskStart("next", "npm run dev", async () => {
      stops.push("next");
      await listener.onTaskEndedAsync(new TaskEnd("next", BackgroundTaskStatus.Stopped));
    });
    await listener.onTaskStartedAsync(first);
    const ending = listener.onTaskEndedAsync(new TaskEnd("first", BackgroundTaskStatus.Completed));
    await listener.onTaskStartedAsync(next);
    await ending;
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.until("the next command's stop", () => stops.length === 1, host.runs());
    await host.engine.waitForIdle();
    const tasks = await host.tasks.listAsync(new ChatIdParams(chat.id));

    Assert.areEqual(JSON.stringify(["next"]), JSON.stringify(stops));
    Assert.areEqual(JSON.stringify([["npm run build", BackgroundTaskStatus.Completed], ["npm run dev", BackgroundTaskStatus.Stopped]]),
      JSON.stringify(tasks.filter(t => t.command.startsWith("npm")).map(t => [t.command, t.status]).sort()));
  }

  @TestMethod
  public async logsAHelperThatCannotReadItsChatWhenItsProviderReportsABackgroundCommandAfterItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const late = Promise.withResolvers<ITurnListener>();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        late.resolve(listener);
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Serve", "Serve."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };
    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    const listener = await late.promise;
    const failure = new RangeError("The database is locked.");
    const find = host.chats.findAsync.bind(host.chats);
    let failed = false;
    host.chats.findAsync = async (chatId, transaction) => {
      if (!failed) {
        failed = true;
        throw failure;
      }
      return await find(chatId, transaction);
    };

    await listener.onTaskStartedAsync(new TaskStart("late", "npm run dev", () => Promise.resolve()));
    const id = (await ChildRunsTests.rowOfAsync(host, reply)).toolUseId;
    Assert.isNotNull(id);
    const line = Resources.formatSubAgentNotStopped(id, Resources.formatFailureKind(failure));
    await host.until("the logged failure", () => host.log.lines.includes(line), host.runs());
    await listener.onTaskEndedAsync(new TaskEnd("late", BackgroundTaskStatus.Completed));
    await host.engine.waitForIdle();

    Assert.isTrue(failed);
  }

  @TestMethod
  public async stopsARunningTeammateWhoseOwnProviderPlansWhenPlanFirstIsTurnedOnUnderATurnWhoseProviderCannotPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "bypass");
    other.planMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    other.holdTurn = (_request, signal) => ChildRunsTests.abortOf(signal);
    const ended: SubAgent[] = [];
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana"));
      await other.requested(1);
      await dropped.promise;
      while (ended.length < 1)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the running teammate", () => other.requests.length === 1, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "auto", null, SubAgentStatus.Stopped]]), JSON.stringify(ended.map(t => ChildRunsTests.rowFields(t))));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatSubAgentStoppedByCeiling("Fix it")));
  }

  @TestMethod
  public async unwindsAHelperWhoseRowCannotBeSavedSoItsTurnEndsWithNoHelperLeftRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const failure = new RangeError("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    let failed = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (!failed && message.details.some(t => t.kind === DetailKind.SubAgent && SubAgent.fromJson(t.payload).status === SubAgentStatus.Running)) {
        failed = true;
        throw failure;
      }
      await update(message, transaction);
    };
    await ChildRunsTests.unwindsAsync(host, failure);
  }

  @TestMethod
  public async logsAHelperWhoseStartAndFailedEndCannotBeSavedAndStillEndsItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const failure = new RangeError("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    let refusals = 0;
    host.messages.updateAsync = async (message, transaction) => {
      if (refusals < 2 && message.details.some(t => t.kind === DetailKind.SubAgent)) {
        refusals += 1;
        throw failure;
      }
      await update(message, transaction);
    };
    const errors: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      errors.push((await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.")), RangeError))
        .message);
    };

    const reply = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.engine.waitForIdle();

    const [before, after] = Resources.formatSubAgentNotSaved("\u0000", Resources.formatFailureKind(failure)).split("\u0000");
    const logged = host.log.lines.filter(t => t.startsWith(before ?? "-") && t.endsWith(after ?? "-")).length;
    const status = await ChildRunsTests.statusAsync(host, reply.id);
    Assert.areEqual(JSON.stringify([[failure.message], MessageStatus.Completed, 1, 0]),
      JSON.stringify([errors, status, logged, host.adapter.requests.filter(t => t.prompt === "Fix it.").length]));
  }

  @TestMethod
  public async unwindsAHelperWhoseTaskCannotBeRegisteredSoItsTurnEndsWithNoHelperLeftRunning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const failure = new RangeError("The disk is full.");
    const start = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = (chatId, messageId, kind, started, teammateId) => started.command === "Fix it" ? Promise.reject(failure)
      : start(chatId, messageId, kind, started, teammateId);
    await ChildRunsTests.unwindsAsync(host, failure);
  }

  @TestMethod
  public async refusesAPlainHelperWhoseMemberWasRaisedDuringTheTurnWhenItsProviderHasNoModeAsLowAsTheTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["edits", "bypass"];
    host.adapter.editsUnaskedModes = ["edits"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null, null, "gone"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "edits" }, alice.providerId));
      const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.")),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.message}`);
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice fix", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.InvalidParams} ${Resources.formatSubAgentModeTooHigh(Resources.helperType, "edits",
      Resources.formatHandOffModeUnlisted("gone"))}`]), JSON.stringify(refusals));
  }

  @TestMethod
  public async withdrawsAHelpersApprovalOnceItsProviderAbortsTheAsk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "bypass");
    const chat = await host.createChatAsync();
    const asked = new AbortController();
    const answers: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        const ask = new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null, [ChildRunsTests.allow, ChildRunsTests.deny]);
        answers.push((await Assert.throwsAsync(() => listener.onApprovalRequested(ask, asked.signal), ServiceException)).info.name);
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    asked.abort();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict]), JSON.stringify(answers));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
  }

  @TestMethod
  public async logsAQueuedHelperThatPlanFirstStopsButWhoseEndCannotBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const failure = new RangeError("The disk is full.");
    const update = host.messages.updateAsync.bind(host.messages);
    host.messages.updateAsync = async (message, transaction) => {
      if (message.details.some(t => t.kind === DetailKind.SubAgent && t.text === "Second" && SubAgent.fromJson(t.payload).status !== SubAgentStatus.Running))
        throw failure;
      await update(message, transaction);
    };
    const queued = Promise.withResolvers<string>();
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      const parent = host.adapter.lastListener;
      host.adapter.plansFirst = () => {
        parent?.onPlanReturned?.();
        return Promise.resolve([]);
      };
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "First", "First."));
      const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Second", "Second."))).toolUseId;
      Assert.isNotNull(id);
      queued.resolve(id);
      await dropped.promise;
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.until("the running helper", () => host.adapter.requests.length === 2, host.runs());
    const line = Resources.formatSubAgentNotStopped(await queued.promise, Resources.formatFailureKind(failure));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    await host.until("the logged stop", () => host.log.lines.includes(line), host.runs());
    host.messages.updateAsync = update;
    dropped.resolve();
    await host.engine.waitForIdle();

    Assert.isTrue(host.log.lines.includes(line));
  }

  @TestMethod
  public async capsAHelperWhoseTeammateIsRaisedDuringTheTurnAtTheTurnsModeAndRefusesAQueuedOneWhoseModeChangedBeforeItRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null, null, "edits"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const raised = Promise.withResolvers<void>();
    const ended: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      if (request.prompt === "Raised.")
        return raised.promise;
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return undefined;
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "bypass" }, alice.providerId));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Raised", "Raised."));
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Queued", "Queued."));
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "ask" }, alice.providerId));
      raised.resolve();
      while (ended.length < 2)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
      return undefined;
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice fix", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Queued", SubAgentStatus.Failed, Resources.formatSubAgentTeammateChanged(Resources.helperType)],
      ["Raised", SubAgentStatus.Completed, null]]), JSON.stringify([...ended].sort((a, b) => a.description.localeCompare(b.description))
      .map(t => [t.description, t.status, t.status === SubAgentStatus.Failed ? t.summary : null])));
    Assert.areEqual(JSON.stringify([["Raised.", "edits"]]),
      JSON.stringify(host.adapter.requests.filter(t => t.prompt.endsWith(".")).map(t => [t.prompt, t.requested.mode])));
  }

  @TestMethod
  public async deniesEveryAskOfAReadOnlyHelperWithANoteAndOffersAHelperThatAsksBeforeEditsOnlyOneTimeAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    const provider = await host.providerOfAsync();
    const chat = await host.createChatAsync();
    const answers: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        answers.push(await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.FileChange, "edit", "Write a.txt", null,
          [ChildRunsTests.allow, ChildRunsTests.allowForSession, ChildRunsTests.deny])));
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };

    const [planning] = (await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Plan", null, null),
      new RequestedSettings("fake", null, null, null, "plan"), provider.id))).replies;
    await host.engine.waitForIdle();
    const [asking] = (await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Ask", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), provider.id))).replies;
    Assert.isDefined(planning);
    Assert.isDefined(asking);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(asking.id)).length === 1, host.runs());
    const pending = await host.approvals.listPendingAsync(asking.id);
    for (const approval of pending)
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([ChildRunsTests.deny.id, ChildRunsTests.allow.id]), JSON.stringify(answers));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, planning, Resources.formatTeammateSubAgentDenied(Resources.helperType, "plan", "Write a.txt")));
    Assert.areEqual(JSON.stringify([["accept", "decline"]]), JSON.stringify(pending.map(t => t.options.map(o => o.id))));
  }

  @TestMethod
  public async stopsAHelperWhenPlanFirstIsTurnedOnEvenIfItsStopNoteCantBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const stopped = Resources.formatSubAgentStoppedByCeiling("Fix it");
    const update = host.messages.updateAsync.bind(host.messages);
    let failed = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (!failed && message.details.some(t => t.text === stopped)) {
        failed = true;
        throw new RangeError("The disk is full.");
      }
      await update(message, transaction);
    };
    const ended: SubAgent[] = [];
    const dropped = Promise.withResolvers<void>();
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return ChildRunsTests.abortOf(signal);
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      await dropped.promise;
      while (ended.length < 1)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
      return undefined;
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.until("the running helper", () => host.adapter.requests.length === 2, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.engine.planFirstAsync(chat.id);
    dropped.resolve();
    await host.engine.waitForIdle();

    const [child] = ended;
    Assert.isDefined(child);
    Assert.isTrue(failed);
    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(ended.map(t => t.status)));
    Assert.isTrue(host.log.lines.includes(Resources.formatSubAgentNoteNotSaved(String(child.toolUseId), Resources.formatFailureKind(new RangeError("The disk is full.")))),
      host.log.lines.join("\n"));
  }

  @TestMethod
  public async deniesAHelpersAskAnsweredJustAsPlanFirstIsTurnedOnWhileItsStopNoteIsStillBeingSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChildRunsTests.ladder(host, "bypass");
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const stopped = Resources.formatSubAgentStoppedByCeiling("Fix it");
    const update = host.messages.updateAsync.bind(host.messages);
    const saving = Promise.withResolvers<void>();
    let answered = false;
    host.messages.updateAsync = async (message, transaction) => {
      if (answered && message.status === MessageStatus.Running) {
        answered = false;
        await host.engine.planFirstAsync(chat.id);
      }
      if (message.details.some(t => t.text === stopped))
        await saving.promise;
      await update(message, transaction);
    };
    const answers: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        const listener = host.adapter.lastListener;
        Assert.isNotNull(listener);
        answers.push(await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run rm a.txt", null,
          [ChildRunsTests.allow, ChildRunsTests.allowForSession, ChildRunsTests.deny])));
        ChangeSignal.notify();
        return;
      }
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      for (let left = 1; left > 0;)
        left = (await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).running.length;
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    answered = true;
    for (const approval of await host.approvals.listPendingAsync(reply.id))
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allowForSession.id));
    await host.until("the helper's answer", () => answers.length === 1, host.runs());
    const early = [...answers];
    saving.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([ChildRunsTests.deny.id]), JSON.stringify(early));
    Assert.areEqual(SubAgentStatus.Stopped, (await ChildRunsTests.rowOfAsync(host, reply)).status);
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, stopped));
  }

  @TestMethod
  public async keepsATurnThatPlansFirstAtItsPlanModeAfterItsPlanIsApprovedSoATeammateItStartsThenOnlyReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      await listener.onDetailAsync(new TurnDetail(DetailKind.Plan, "Plan", new ReplyPlan([], null, "Clean up", false, true).toJson(), "plan-1"));
      const token = ChildRunsTests.tokenOf(request);
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    const stored = await host.chats.findAsync(chat.id);
    Assert.isNotNull(stored);
    Assert.isFalse(stored.plansFirst(stored.responder?.teammateId ?? null));
    Assert.areEqual(JSON.stringify([["Dana", "plan", "auto", SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify(["plan"]), JSON.stringify(other.requests.map(t => t.requested.mode)));
  }

  @TestMethod
  @TestData(true, "edits", "auto", null)
  @TestData(true, "ask", "default", "auto")
  @TestData(true, null, "plan", "auto")
  @TestData(false, "edits", "auto", null)
  @TestData(false, null, "plan", "auto")
  public async liftsATurnsCeilingAfterItsPlanIsApprovedOnlyOnceItsSessionReportsTheModeItLeftPlanFor(startsPlanning: boolean, left: string | null,
    mode: string, cappedFrom: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, startsPlanning));
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      if (!startsPlanning) {
        await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
        listener.onPlanReturned?.();
        await host.engine.planFirstAsync(chat.id);
        Assert.isTrue(await listener.onPlanLeavingAsync?.() === true);
      }
      await listener.onDetailAsync(new TurnDetail(DetailKind.Plan, "Plan", new ReplyPlan([], null, "Clean up", false, true).toJson(), "plan-1"));
      if (!Object.isNull(left))
        await listener.onPlanLeftAsync(left);
      const token = ChildRunsTests.tokenOf(request);
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", mode, cappedFrom, SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([mode]), JSON.stringify(other.requests.map(t => t.requested.mode)));
  }

  @TestMethod
  public async failsATeammateWhoseModeChangedWhileItsAccountQuestionWaitedStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    other.sharedServerUnavailable = () => null;
    other.savedSecretsUnavailable = () => null;
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const server = await host.sharedServers.createAsync(SharedMcpServerDefinition.gitHub);
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, dana.providerId, true));
    host.accounts.hold = async consent => {
      if (!Object.isNull(consent))
        await consent.allowsAsync("octocat", "https://github.com");
    };
    const rows = ChildRunsTests.startsOn(host, host.adapter, "Dana");

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the account question", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    await host.teammates.updateAsync(TeammateUpdateParams.of(dana.id, { mode: "default" }, dana.providerId));
    for (const approval of await host.approvals.listPendingAsync(reply.id)) {
      const allow = approval.options.find(t => t.outcome === ApprovalOutcome.Approved);
      Assert.isDefined(allow);
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, allow.id));
    }
    await host.engine.waitForIdle();

    const row = await ChildRunsTests.rowOfAsync(host, reply);
    Assert.areEqual(JSON.stringify([["Dana", "auto", null, SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([SubAgentStatus.Failed, Resources.formatSubAgentTeammateChanged("Dana")]), JSON.stringify([row.status, row.summary]));
    Assert.areEqual(0, other.requests.length);
  }

  @TestMethod
  public async checksATeammatesProviderTeamRunHasntCheckedYetRefusingOneThatIsntInstalled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const hal = await ChildRunsTests.memberAsync(host, chat, "Hal", "auto", "Missing");
    const ivy = await ChildRunsTests.memberAsync(host, chat, "Ivy", "auto", "Fresh");
    const jo = await ChildRunsTests.memberAsync(host, chat, "Jo", "auto", "Broken");
    const unchecked = [hal, ivy].map(t => t.providerId);
    const check = host.providers.checkAsync.bind(host.providers);
    host.providers.checkAsync = params => params.providerId === jo.providerId ? Promise.reject(new RangeError("The check broke.")) : check(params);
    const refusals: string[] = [];
    const rows: SubAgent[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      const broken = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Jo")),
        ServiceException);
      refusals.push(`${broken.info.name} ${broken.message}`);
      other.signInCheck = new SignInCheck(AuthStatus.Error, null, null, "other isn't installed");
      const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Hal")),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.message}`);
      other.signInCheck = new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null);
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Look", "Look.", "Ivy")));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    const before: AuthStatus[] = [];
    for (const id of unchecked) {
      const found = await host.providers.findAsync(id);
      Assert.isNotNull(found);
      before.push(found.authStatus);
    }

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([AuthStatus.Unknown, AuthStatus.Unknown]), JSON.stringify(before));
    Assert.areEqual(JSON.stringify([`${ErrorCode.Unavailable} ${Resources.formatSubAgentTeammateUnavailable("Jo")}`,
      `${ErrorCode.Unavailable} ${Resources.formatSubAgentTeammateUnavailable("Hal")}`]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([["Ivy", "auto", null, SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify(["Look."]), JSON.stringify(other.requests.map(t => t.prompt)));
  }

  @TestMethod
  public async capsATeammateAQueuedWakeStartsByTheModeTheWakeRunsInNotOneRaisedWhileItWaited(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const fake = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", fake.id, Harness.Provider, null, null, null, "ask"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice start the server", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    host.adapter.holdUntilAbort = true;
    const running = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice check the logs", null, null, [], [alice.id]));
    const [own] = running.replies;
    Assert.isDefined(own);
    await host.until("the running reply", async () => await ChildRunsTests.statusAsync(host, own.id) === MessageStatus.Running, host.runs());

    const wake = await listener.onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "bypass"));
    await host.engine.cancelAsync(new MessageIdParams(own.id));
    await host.until("the wake reply", async () => (await ChildRunsTests.chatAsync(host, chat.id)).some(t => t.id !== own.id && t.status === MessageStatus.Running),
      host.runs());
    const token = SenderEnvironment.read(wake.environment);
    Assert.isNotNull(token);
    const row = await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana"));
    await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    wake.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["ask", ["Dana", "default", "auto", SubAgentStatus.Running]]), JSON.stringify([wake.mode, ChildRunsTests.rowFields(row)]));
    Assert.areEqual(JSON.stringify(["default"]), JSON.stringify(other.requests.map(t => t.requested.mode)));
  }

  @TestMethod
  public async replacesEveryNameTeamRunGivesATeammatesApprovalAndKeepsAPayloadThatIsntAnObjectUnderItsOwnName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    const payloads: JsonValue[] = [{ command: "ls", subAgentCappedFrom: "bypass", subAgentMode: "bypass", nativePayload: 1, nativeSubAgent: "forged" }, "raw",
      ["a"]];
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      for (const payload of payloads)
        await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run ls", payload,
          [ChildRunsTests.allow, ChildRunsTests.deny], true));
    };
    const asked: JsonValue[] = [];

    const reply = await ChildRunsTests.sendAsync(host, chat);
    for (let count = 1; count <= payloads.length; count++) {
      await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
      for (const approval of await host.approvals.listPendingAsync(reply.id)) {
        Assert.isFalse(approval.isSummaryWhole);
        asked.push(approval.payload);
        await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
      }
    }
    await host.engine.waitForIdle();

    const names = { subAgent: "Fix it", subAgentTeammate: "Dana", subAgentMode: "auto" };
    Assert.areEqual(JSON.stringify([{ command: "ls", ...names }, { nativePayload: "raw", ...names }, { nativePayload: ["a"], ...names }]),
      JSON.stringify(asked));
  }

  @TestMethod
  public async offersATeammateBelowUnrestrictedOnlyOneTimeAnswersSoEachLaterAskComesBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const asked: string[][] = [];
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      for (const id of ["req-1", "req-2"])
        await listener.onApprovalRequested(new ApprovalAsk(id, ApprovalKind.Command, "exec", "Run npm test", "npm test",
          [ChildRunsTests.allow, ChildRunsTests.allowForSession, ChildRunsTests.deny]));
      await listener.onApprovalRequested(new ApprovalAsk("req-3", ApprovalKind.Command, "exec", "Run npm ci", "npm ci",
        [ChildRunsTests.allowForSession, ChildRunsTests.deny]));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    for (let count = 1; count <= 2; count++) {
      await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
      const pending = await host.approvals.listPendingAsync(reply.id);
      for (const approval of pending) {
        asked.push(approval.options.map(t => t.id));
        await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
      }
    }
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["accept", "decline"], ["accept", "decline"]]), JSON.stringify(asked));
    Assert.isTrue(await ChildRunsTests.notesAsync(host, reply, Resources.formatTeammateSubAgentDenied("Dana", "auto", "Run npm ci")));
  }

  @TestMethod
  public async leavesTheReplysOwnPlanOwedWhenItsTeammateSubAgentApprovesAPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    other.explorerMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const rows = ChildRunsTests.startsOn(host, host.adapter, "Dana");
    other.steps = [new TurnDetail(DetailKind.Plan, "Plan", new ReplyPlan([], null, "Clean up", false, true).toJson(), "plan-1")];

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Dana", "plan", "auto", SubAgentStatus.Running]]), JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    const stored = await host.chats.findAsync(chat.id);
    Assert.isNotNull(stored);
    Assert.isTrue(stored.plansFirst(null));
  }

  @TestMethod
  public async deniesAnAskOfAHandedTeammateStillOwingItsPlanThoughTheReplysOwnPlanIsApproved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    other.planMode = "plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const provider = await host.providerOfAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, null, null));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, bob.id);
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    const answers: string[] = [];
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      answers.push(await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run npm test", "npm test",
        [ChildRunsTests.allow, ChildRunsTests.deny])));
    };

    const [reply] = (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob check", null, null, [], [bob.id]))).replies;
    Assert.isDefined(reply);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    const [approval] = await host.approvals.listPendingAsync(reply.id);
    Assert.isDefined(approval);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([true]), JSON.stringify(other.requests.map(t => t.requested.planFirst)));
    Assert.areEqual(`${ChildRunsTests.deny.id} ${ChildRunsTests.deny.id}`, `${decided.decision ?? "none"} ${answers.join(",")}`);
  }

  @TestMethod
  @TestData(false, "accept,true,accept")
  @TestData(true, "accept,false,decline")
  public async letsAHandedTeammateOfAnotherProviderWorkOnceItsPlanIsApprovedUnlessPlanFirstIsTurnedOnAgainAsync(replanned: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    host.adapter.planMode = "plan";
    host.adapter.planExitKind = "ExitPlanMode";
    other.planMode = "plan";
    other.planExitKind = "submit_plan";
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const provider = await host.providerOfAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, null, null));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, bob.id);
    const rows = ChildRunsTests.startsOn(host, host.adapter, "Dana");
    const seen: string[] = [];
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      seen.push(await listener.onApprovalRequested(new ApprovalAsk("plan-1", ApprovalKind.Tool, "submit_plan", "Tidy", { plan: "# Tidy" },
        [ChildRunsTests.allow, ChildRunsTests.deny])));
      if (replanned)
        host.engine.planFirstRequested(chat.id);
      const leaves = await listener.onPlanLeavingAsync?.();
      seen.push(String(leaves));
      if (leaves === true)
        listener.onPlanLeft?.();
      seen.push(await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run npm test", "npm test",
        [ChildRunsTests.allow, ChildRunsTests.deny])));
    };

    const [reply] = (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob check", null, null, [], [bob.id]))).replies;
    Assert.isDefined(reply);
    for (let count = 1; count <= 2; count++) {
      await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
      const [approval] = await host.approvals.listPendingAsync(reply.id);
      Assert.isDefined(approval);
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    }
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([true]), JSON.stringify(other.requests.map(t => t.requested.planFirst)));
    Assert.areEqual(expected, seen.join(","));
    const details = (await host.messages.findAsync(reply.id))?.details ?? [];
    const row = details.find(t => t.kind === DetailKind.SubAgent);
    Assert.areEqual(1, rows.length);
    Assert.isDefined(row);
    Assert.areEqual(JSON.stringify(replanned ? [row.sequence] : []),
      JSON.stringify(details.filter(t => t.text === Resources.planApprovalWithdrawn).map(t => t.parentSequence)));
  }

  @TestMethod
  public async selectsTheSharedServersOfAHandedTeammateOnlyOnceItLeftItsPlanAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    other.planMode = "plan";
    other.sharedServerUnavailable = () => null;
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, dana.providerId, true));
    const unset = await host.sharedServers.createAsync(new SharedMcpServerDefinition("unset", SharedMcpTransport.Stdio, "npx", [], ["UNSET_KEY"], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(unset.id, dana.providerId, true));
    const provider = await host.providerOfAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, null, null));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.chats.approvePlanAsync(chat.id, bob.id);
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    const stop = new AbortController();
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    let stops = true;
    host.sharedServers.selectAsync = async (chosen, teammateId, folder, consent) => {
      const selected = await select(chosen, teammateId, folder, consent);
      if (stops)
        stop.abort();
      return selected;
    };
    const seen: string[] = [];
    other.holdTurn = async request => {
      const names = async (signal?: AbortSignal): Promise<string> => (await request.selectServersAsync(signal)).servers.map(t => t.name).join();
      seen.push(request.sharedServers.map(t => t.name).join(), await names());
      other.lastListener?.onPlanLeft?.();
      seen.push(await names(stop.signal));
      stops = false;
      seen.push(await names(), await names());
    };

    const [reply] = (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob check", null, null, [], [bob.id]))).replies;
    Assert.isDefined(reply);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([true]), JSON.stringify(other.requests.map(t => t.requested.planFirst)));
    Assert.isTrue(stop.signal.aborted);
    Assert.areEqual(JSON.stringify(["", "", "", "search", "search"]), JSON.stringify(seen));
    const left = Resources.formatSharedMcpServerLeftOut("unset", Resources.formatSharedMcpVariableUnset("UNSET_KEY"));
    Assert.areEqual(1, (await host.messages.findAsync(reply.id))?.details.filter(t => t.text === left).length);
  }

  @TestMethod
  public async givesAHelperThatWaitedBehindAnotherTheSharedServersAfterTheReplyEndedAsync(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.sharedServerUnavailable = () => null;
    const server = await host.sharedServers.createAsync(new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null));
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, (await host.providerOfAsync()).id, true));
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "First." ? held.promise : undefined;
      for (const description of ["First", "Second"])
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", description, `${description}.`));
      return undefined;
    };
    const servers = (): string => JSON.stringify(host.adapter.requests.filter(t => t.prompt.endsWith("."))
      .map(t => `${t.prompt} ${t.sharedServers.map(u => u.name).join()}`));

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the reply's end", async () => await ChildRunsTests.statusAsync(host, reply.id) === MessageStatus.Completed, host.runs());
    await host.until("the first helper", () => host.adapter.requests.some(t => t.prompt === "First."));
    const before = servers();
    held.resolve();
    await host.until("the second helper", () => host.adapter.requests.some(t => t.prompt === "Second."));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["First. search"]), before);
    Assert.areEqual(JSON.stringify(["First. search", "Second. search"]), servers());
  }

  @TestMethod
  public async refusesATeammateWhoseProviderIsntInstalledOrWhoseSignInExpired(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "ask");
    const chat = await host.createChatAsync();
    const hal = await ChildRunsTests.memberAsync(host, chat, "Hal", "default", "Broken");
    const ivy = await ChildRunsTests.memberAsync(host, chat, "Ivy", "default", "Stale");
    other.signInCheck = new SignInCheck(AuthStatus.Error, null, null, "codex isn't installed");
    await host.providers.checkAsync(new ProviderIdParams(hal.providerId));
    other.signInCheck = new SignInCheck(AuthStatus.Expired, null, "1.0.0", null);
    await host.providers.checkAsync(new ProviderIdParams(ivy.providerId));
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      for (const name of ["Hal", "Ivy"]) {
        const params = new SubAgentStartParams(token, "helper", "Look", "Look.", name);
        const refused = await Assert.throwsAsync(() => host.engine.startSubAgentAsync(params), ServiceException);
        refusals.push(`${refused.info.name} ${refused.message}`);
      }
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.Unavailable} ${Resources.formatSubAgentTeammateUnavailable("Hal")}`,
      `${ErrorCode.Unavailable} ${Resources.formatSubAgentTeammateUnavailable("Ivy")}`]), JSON.stringify(refusals));
    Assert.areEqual(0, other.requests.length);
  }

  @TestMethod
  public async stopsATeammateWaitingOnItsAccountQuestionStartingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    other.sharedServerUnavailable = () => null;
    other.savedSecretsUnavailable = () => null;
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const server = await host.sharedServers.createAsync(SharedMcpServerDefinition.gitHub);
    await host.sharedServers.setProviderAsync(new SharedMcpProviderSetParams(server.id, dana.providerId, true));
    host.accounts.hold = async consent => {
      if (!Object.isNull(consent))
        await consent.allowsAsync("octocat", "https://github.com");
    };
    const stops: SubAgent[] = [];
    const asked = Promise.withResolvers<void>();
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      const id = (await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", "Dana"))).toolUseId;
      Assert.isNotNull(id);
      await asked.promise;
      stops.push(await host.engine.stopSubAgent(new SubAgentStopParams(token, id)));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("the account question", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    asked.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([SubAgentStatus.Stopped]), JSON.stringify(stops.map(t => t.status)));
    Assert.areEqual(0, other.requests.length);
  }

  @TestMethod
  public async offersAnUnrestrictedTeammateUnderAnUnrestrictedTurnEveryAnswerEvenInAModeItsProviderNoLongerLists(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "bypass");
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Eve", "custom");
    other.modeIds = other.modeIds.filter(t => t !== "custom");
    const rows = ChildRunsTests.startsOn(host, host.adapter, "Eve");
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      await listener.onApprovalRequested(new ApprovalAsk("req-1", ApprovalKind.Command, "exec", "Run npm test", null,
        [ChildRunsTests.allow, ChildRunsTests.allowForSession, ChildRunsTests.deny]));
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.until("an approval", async () => (await host.approvals.listPendingAsync(reply.id)).length === 1, host.runs());
    const pending = await host.approvals.listPendingAsync(reply.id);
    for (const approval of pending)
      await host.engine.decideAsync(new ApprovalDecideParams(approval.id, ChildRunsTests.allow.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["Eve", Resources.formatHandOffModeUnlisted("custom"), null, SubAgentStatus.Running]]),
      JSON.stringify(rows.map(t => ChildRunsTests.rowFields(t))));
    Assert.areEqual(JSON.stringify([["accept", "acceptForSession", "decline"]]), JSON.stringify(pending.map(t => t.options.map(o => o.id))));
    Assert.areEqual(JSON.stringify(["custom"]), JSON.stringify(other.requests.map(t => t.requested.mode)));
  }

  @TestMethod
  public async closesTheSessionOfATeammateSubAgentWithItsChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const closed: string[] = [];
    other.closeSessions = ids => ChildRunsTests.record(closed, "other", ids);
    const chat = await host.createChatAsync();
    await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    await ChildRunsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.areEqual(JSON.stringify(["other session-1"]), JSON.stringify(closed));
  }

  @TestMethod
  public async keepsATeammatesPlanUseUnderItsOwnProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 40, null)], new Date(0).toISOString());
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([["other", dana.providerId]]), JSON.stringify(host.planUsage.list().map(t => [t.kind, t.providerId])));
  }

  @TestMethod
  public async keepsNoPlanUseATeammateSubAgentReportsOfAnAccountItsProviderLeftMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = ChildRunsTests.ladder(host, "edits");
    const chat = await host.createChatAsync();
    const dana = await ChildRunsTests.memberAsync(host, chat, "Dana", "auto");
    const provider = new ProviderIdParams(String(dana.providerId));
    await host.providers.checkAsync(provider);
    ChildRunsTests.startsOn(host, host.adapter, "Dana");
    const kept: number[] = [];
    other.holdTurn = async () => {
      const listener = other.lastListener;
      Assert.isNotNull(listener);
      await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 40, null)], new Date(0).toISOString());
      kept.push(host.planUsage.list().length);
      other.signInCheck = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity("other@example.com", "plus"), "1.0.0", null);
      await host.providers.checkAsync(provider);
      await listener.onPlanUsageAsync([new PlanWindow(PlanWindowName.FiveHour, 100, null)], new Date(1).toISOString());
      kept.push(host.planUsage.list().length);
    };

    await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();

    Assert.areEqual("1,0", kept.join());
  }

  private static readonly refusedStarts: readonly SubAgentStartParams[] = [
    new SubAgentStartParams("token", "helper", "Look", "Look.", "Zed"),
    new SubAgentStartParams("token", "helper", "Look", "Look.", "Dan"),
    new SubAgentStartParams("token", "helper", "Look", "Look.", "alice"),
    new SubAgentStartParams("token", "explorer", "Look", "Look.", "Bob"),
    new SubAgentStartParams("token", "helper", "Look", "Look.", "Carol"),
    new SubAgentStartParams("token", "helper", "Look", "Look.", "Bob")
  ];

  private static readonly queued: readonly string[] = ["Dana", "Eve", "Finn", "Gail"];
  private static readonly hour: number = 3_600_000;

  private static async unwindsAsync(host: CoreHost, failure: Error): Promise<void> {
    const errors: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      errors.push((await Assert.throwsAsync(() => host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.")), RangeError))
        .message);
    };

    const reply = await ChildRunsTests.sendAsync(host, await host.createChatAsync());
    await host.engine.waitForIdle();

    const row = await ChildRunsTests.rowOfAsync(host, reply);
    Assert.areEqual(JSON.stringify([[failure.message], MessageStatus.Completed, SubAgentStatus.Failed, failure.message, 0, [ChildRunsTests.HEADED_CHECK]]),
      JSON.stringify([errors, await ChildRunsTests.statusAsync(host, reply.id), row.status, row.summary,
        (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id FROM chatWakes"))).length,
        host.adapter.requests.map(t => t.prompt)]));
    Assert.isFalse((await host.tasks.listAsync(new ChatIdParams(reply.chatId))).some(t => t.status === BackgroundTaskStatus.Running));
  }

  private static startsOn(host: CoreHost, adapter: FakeProviderAdapter, teammate: string): readonly SubAgent[] {
    const rows: SubAgent[] = [];
    adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      rows.push(await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it.", teammate)));
      await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50));
    };
    return rows;
  }

  private static async notesAsync(host: CoreHost, reply: Message, text: string): Promise<boolean> {
    const stored = await host.messages.findAsync(reply.id);
    Assert.isNotNull(stored);
    return stored.details.some(t => t.kind === DetailKind.Note && t.text === text);
  }

  private static atSecondSelect(host: CoreHost, change: () => Promise<void>): void {
    let selects = 0;
    const select = host.sharedServers.selectAsync.bind(host.sharedServers);
    host.sharedServers.selectAsync = async (chosen, teammateId, folder, consent) => {
      selects++;
      if (selects === 2)
        await change();
      return await select(chosen, teammateId, folder, consent);
    };
  }

  private static async helperRestrictedAsync(host: CoreHost, chat: Chat, ended: SubAgent[]): Promise<Message> {
    ChildRunsTests.ladder(host, "edits");
    host.adapter.planMode = "plan";
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Fix it", "Fix it."));
      while (ended.length < 1)
        ended.splice(0, ended.length, ...(await host.engine.waitSubAgents(new SubAgentWaitParams(token, [], 50))).ended);
    };

    const reply = await ChildRunsTests.sendAsync(host, chat);
    await host.engine.waitForIdle();
    return reply;
  }

  private static ladder(host: CoreHost, parentMode: string): FakeProviderAdapter {
    host.adapter.modeIds = [parentMode, ...["edits", "ask", "plan", "bypass"].filter(t => t !== parentMode)];
    host.adapter.editsUnaskedModes = ["edits"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    host.adapter.readOnlyModes = ["plan"];
    host.adapter.unrestrictedModes = ["bypass"];
    const other = new FakeProviderAdapter("other");
    other.models = ["other-small"];
    other.modeIds = ["default", "bypass", "auto", "plan", "custom"];
    other.unrestrictedModes = ["bypass"];
    other.editsUnaskedModes = ["auto"];
    other.asksBeforeEditsModes = ["default"];
    other.readOnlyModes = ["plan"];
    host.registry.register(other);
    return other;
  }

  private static async memberAsync(host: CoreHost, chat: Chat, name: string, mode: string | null, label: string = "Other"): Promise<Teammate> {
    const listed = (await host.providers.listAsync()).find(t => t.label === label);
    const provider = Object.isUndefined(listed) ? await host.createProviderAsync("other", label) : listed;
    const teammate = await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, "other-small", null, null, mode));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    return teammate;
  }

  private static rowFields(row: SubAgent): (string | null)[] {
    return [row.teammate, row.mode, row.cappedFrom, row.status];
  }

  private static async sendAsync(host: CoreHost, chat: Chat, model: string | null = null): Promise<Message> {
    const [reply] = (await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Check", null, null),
      new RequestedSettings("fake", model, null), (await host.providerOfAsync()).id))).replies;
    Assert.isDefined(reply);
    return reply;
  }

  private static async statusAsync(host: CoreHost, id: string): Promise<MessageStatus> {
    const found = await host.messages.findAsync(id);
    Assert.isNotNull(found);
    return found.status;
  }

  private static async rowOfAsync(host: CoreHost, reply: Message): Promise<SubAgent> {
    const row = (await host.messages.findAsync(reply.id))?.details.find(t => t.kind === DetailKind.SubAgent);
    Assert.isDefined(row);
    return SubAgent.fromJson(row.payload);
  }

  private static abortOf(signal: AbortSignal): Promise<void> {
    return signal.aborted ? Promise.resolve() : new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  }

  @TestMethod
  public async asksAHighCardBeforeEachStartInAModeThatAsksAndAnswersOnlyThatStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync("cards");
    const chat = await host.createChatAsync(project);
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
      const params = new CommandStartParams(token, "npm run dev", "Serve");
      const dispatched = await host.dispatcher.dispatch(new Request("r1", MethodName.CommandStart, params.toJson()), new AbortController().signal);
      started.push(BackgroundTask.fromJson(dispatched.payload));
    };

    const provider = await host.providerOfAsync();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go", null, null),
      new RequestedSettings("fake", null, null, null, "ask"), provider.id));
    await host.engine.waitForIdle();
    const payloads = host.commandCards.map(t => PermissionPayload.fromJson(t.payload));

    Assert.areEqual(2, started.length);
    Assert.areEqual(2, host.commands.started.length);
    const card = [Resources.commandStartTitle, `${Resources.allowOnceOptionId},${Resources.denyOptionId}`];
    Assert.areEqual(JSON.stringify([card, card]), JSON.stringify(host.commandCards.map(t => [t.summary, t.options.map(u => u.id).join()])));
    Assert.areEqual(JSON.stringify([
      [PermissionRisk.High, "npm test", realpathSync(project.rootPath), "Test"],
      [PermissionRisk.High, "npm run dev", realpathSync(project.rootPath), "Serve"]
    ]), JSON.stringify(payloads.map(t => [t.risk, ...t.details.map(u => u.value)])));
  }

  @TestMethod
  public async startsACommandWithoutACardInAModeThatAsksForNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const started: BackgroundTask[] = [];
    const asks: CommandAsk[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      started.push(await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")));
      const params = new CommandStartParams(token, "npm run dev", "Serve");
      const dispatched = await host.dispatcher.dispatch(new Request("r1", MethodName.CommandStart, params.toJson()), new AbortController().signal);
      started.push(BackgroundTask.fromJson(dispatched.payload));
      started.push(await host.engine.startAskedCommandAsync(new CommandStartParams(token, "npm run lint", "Lint"), new AbortController().signal, ask => {
        asks.push(ask);
        return Promise.resolve();
      }));
    };

    const requested = new RequestedSettings("fake", null, null, null, "bypass");
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go", null, null), requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["npm test", "npm run dev", "npm run lint"]), JSON.stringify(host.commands.started.map(t => t.command)));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Running, BackgroundTaskStatus.Running, BackgroundTaskStatus.Running]),
      JSON.stringify(started.map(t => t.status)));
    Assert.areEqual(JSON.stringify([["npm run lint", false]]), JSON.stringify(asks.map(t => [t.command, t.needsAnswer])));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async startsNothingWhoseModeStopsAskingForNothingBeforeItStarts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync();
    const startAsync = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = async (chatId, messageId, kind, start, teammateId) => {
      const started = await startAsync(chatId, messageId, kind, start, teammateId);
      await ChildRunsTests.saveModeAsync(host, chat.id, "ask");
      return started;
    };
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const params = new CommandStartParams(ChildRunsTests.tokenOf(request), "npm test", "Test");
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(params), ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };

    const requested = new RequestedSettings("fake", null, null, null, "bypass");
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Go", null, null), requested, (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.Conflict} ${Resources.commandModeChanged}`]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([host.commandCards.length, host.commands.started.length]));
    Assert.isTrue((await host.tasks.listAsync(new ChatIdParams(chat.id))).some(t => t.status === BackgroundTaskStatus.Stopped));
  }

  @TestMethod
  @TestData("the mode")
  @TestData("the turn")
  public async startsNothingItWasntAllowedOrWhoseFolderModeOrTurnChangedWhileItsCardWaited(changed: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    host.allowsCommands = false;
    const first = join(host.directory.path, "first");
    const second = join(host.directory.path, "second");
    const link = join(host.directory.path, "linked");
    mkdirSync(first);
    mkdirSync(second);
    symlinkSync(first, link, "junction");
    const chat = await host.createChatAsync(await host.projects.openAsync(new ProjectOpenParams(link)));
    const refusals: string[] = [];
    const stops: Promise<unknown>[] = [];
    const answerAsync = async (option: string, change: () => Promise<void>): Promise<void> => {
      await host.until("the command's card", () => host.commandCards.length > refusals.length);
      await change();
      await host.engine.decideAsync(new ApprovalDecideParams(ChildRunsTests.lastOf(host.commandCards).id, option));
    };
    const tryAsync = async (token: string, answering: Promise<void>): Promise<void> => {
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test")), ServiceException);
      await answering;
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await tryAsync(token, answerAsync(Resources.denyOptionId, () => Promise.resolve()));
      await tryAsync(token, answerAsync(Resources.allowOnceOptionId, async () => {
        renameSync(link, join(host.directory.path, "unlinked"));
        symlinkSync(second, link, "junction");
      }));
      await tryAsync(token, changed === "the turn" ? ChildRunsTests.cancelAtCardAsync(host, chat.id, refusals.length, stops)
        : host.until("the command's card", () => host.commandCards.length > refusals.length).then(() => ChildRunsTests.respondInAsync(host, chat.id, "plan")));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();
    await Promise.all(stops);

    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(JSON.stringify([
      `${ErrorCode.Unauthorized} ${Resources.commandStartDenied}`,
      `${ErrorCode.Conflict} ${Resources.commandFolderChanged}`,
      `${ErrorCode.Unauthorized} ${Resources.commandStartDenied}`
    ]), JSON.stringify(refusals));
    Assert.areEqual(0, (await host.tasks.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async startsNothingWhoseCallerStopsOrWhoseModeOrRealFolderChangesWhileItsTaskIsSavedOrWhoseEnvironmentCantBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const first = join(host.directory.path, "first");
    const second = join(host.directory.path, "second");
    const link = join(host.directory.path, "linked");
    mkdirSync(first);
    mkdirSync(second);
    symlinkSync(first, link, "junction");
    const chat = await host.createChatAsync(await host.projects.openAsync(new ProjectOpenParams(link)));
    const caller = new AbortController();
    const changes: (() => Promise<void>)[] = [];
    const startAsync = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = async (chatId, messageId, kind, start, teammateId) => {
      const started = await startAsync(chatId, messageId, kind, start, teammateId);
      await changes.shift()?.();
      return started;
    };
    const refusals: string[] = [];
    const tryAsync = async (token: string, change: (() => Promise<void>) | null, signal?: AbortSignal): Promise<void> => {
      if (!Object.isNull(change))
        changes.push(change);
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test"), signal),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      await tryAsync(token, () => Promise.resolve(caller.abort()), caller.signal);
      await tryAsync(token, () => ChildRunsTests.saveModeAsync(host, chat.id, "plan"));
      await ChildRunsTests.saveModeAsync(host, chat.id, null);
      await tryAsync(token, () => {
        renameSync(link, join(host.directory.path, "unlinked"));
        symlinkSync(second, link, "junction");
        return Promise.resolve();
      });
      for (const unprepared of [new Error("The environment could not be read."), "not an error"]) {
        host.commands.unprepared = unprepared;
        await tryAsync(token, null);
      }
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(JSON.stringify([
      `${ErrorCode.Unauthorized} ${Resources.senderTurnEnded}`,
      `${ErrorCode.Unauthorized} ${Resources.commandReadOnly}`,
      `${ErrorCode.Conflict} ${Resources.commandFolderChanged}`,
      `${ErrorCode.Unavailable} ${Resources.formatCommandNotPrepared("The environment could not be read.")}`,
      `${ErrorCode.Unavailable} ${Resources.formatCommandNotPrepared("not an error")}`
    ]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Stopped, BackgroundTaskStatus.Stopped]),
      JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
  }

  @TestMethod
  public async readsTheModeAfterTheLastFolderLookupSoAModeChangedDuringItStartsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    let isArmed = false;
    const findAsync = host.projects.findAsync.bind(host.projects);
    host.projects.findAsync = async (id: string, transaction?: SqlTransaction): Promise<Project | null> => {
      const found = await findAsync(id, transaction);
      if (isArmed) {
        isArmed = false;
        await ChildRunsTests.saveModeAsync(host, chat.id, "plan");
      }
      return found;
    };
    const startAsync = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = async (chatId, messageId, kind, start, teammateId) => {
      const started = await startAsync(chatId, messageId, kind, start, teammateId);
      isArmed = true;
      return started;
    };
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(ChildRunsTests.tokenOf(request), "npm test", "Test")),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.Unauthorized} ${Resources.commandReadOnly}`]), JSON.stringify(refusals));
    Assert.areEqual(0, host.commands.started.length);
    Assert.areEqual(JSON.stringify([BackgroundTaskStatus.Stopped]), JSON.stringify((await host.tasks.listAsync(new ChatIdParams(chat.id))).map(t => t.status)));
  }

  @TestMethod
  public async keepsTheLastSlotThroughItsLastChecksSoAnotherStartForItIsRefused(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const reached = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let isArmed = false;
    const findAsync = host.chats.findAsync.bind(host.chats);
    host.chats.findAsync = async (id: string, transaction?: SqlTransaction): Promise<Chat | null> => {
      const found = await findAsync(id, transaction);
      if (isArmed) {
        isArmed = false;
        reached.resolve();
        await release.promise;
      }
      return found;
    };
    let armsNext = false;
    const startAsync = host.tasks.startAsync.bind(host.tasks);
    host.tasks.startAsync = async (chatId, messageId, kind, start, teammateId) => {
      const started = await startAsync(chatId, messageId, kind, start, teammateId);
      isArmed = armsNext;
      armsNext = false;
      return started;
    };
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      for (const command of ["npm run dev", "npm run watch", "npm run serve"])
        await host.engine.startCommandAsync(new CommandStartParams(token, command, command));
      armsNext = true;
      const fourth = host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test"));
      await reached.promise;
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(token, "npm run lint", "Lint")), ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
      release.resolve();
      await fourth;
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.Conflict} ${Resources.formatCommandLimitReached(Resources.commandLimit)}`]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify(["npm run dev", "npm run watch", "npm run serve", "npm test"]), JSON.stringify(host.commands.started.map(t => t.command)));
  }

  @TestMethod
  public async cancelsTheSpawnOfAStartedCommandWhenTheChatsModeChangesOrItsTaskIsStoppedButNotOnOtherRequestsOrAnotherChatsChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const seen: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = ChildRunsTests.tokenOf(request);
      const tasks: BackgroundTask[] = [];
      for (const command of ["npm run dev", "npm test", "npm run lint"])
        tasks.push(await host.engine.startCommandAsync(new CommandStartParams(token, command, command)));
      seen.push(ChildRunsTests.launchesOf(host));
      await host.dispatcher.dispatch(new Request("members", MethodName.ChatListMembers, new ChatIdParams(chat.id).toJson()));
      const planning = new RequestedSettings("fake", null, null, null, "plan");
      await host.answeredByAsync(other.id, planning, null);
      const failed = await host.dispatcher.dispatch(new Request("failed", MethodName.ChatSetMemberMode,
        new ChatMemberModeParams(chat.id, "missing-teammate", "plan").toJson()));
      seen.push(`${failed.hasErrors} ${ChildRunsTests.launchesOf(host)}`);
      const [, tested] = tasks;
      Assert.isDefined(tested);
      await host.tasks.stop(new BackgroundTaskIdParams(tested.id));
      seen.push(ChildRunsTests.launchesOf(host));
      await host.answeredByAsync(chat.id, planning, null);
      seen.push(ChildRunsTests.launchesOf(host));
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["open,open,open", "true open,open,open", "open,cancelled,open", "cancelled,cancelled,cancelled"]), JSON.stringify(seen));
  }

  @TestMethod
  public async cancelsTheSpawnOfATeammatesStartedCommandOnlyWhenItsModeChangesNotOnItsRenameOrAnotherTeammatesChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", "Ada's role", providerId, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", providerId, Harness.Provider, null, null));
    const seen: string[] = [];
    host.adapter.holdTurn = async request => {
      await host.engine.startCommandAsync(new CommandStartParams(ChildRunsTests.tokenOf(request), "npm test", "Test"));
      await ChildRunsTests.succeedAsync(host, MethodName.TeammateUpdate, new TeammateUpdateParams(ada.id, "Ada Lovelace", undefined, undefined, undefined,
        undefined, undefined).toJson());
      seen.push(ChildRunsTests.launchesOf(host));
      await ChildRunsTests.succeedAsync(host, MethodName.TeammateUpdate, new TeammateUpdateParams(bob.id, undefined, undefined, undefined, undefined,
        undefined, undefined, undefined, "plan", providerId).toJson());
      await ChildRunsTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(bob.id).toJson());
      seen.push(ChildRunsTests.launchesOf(host));
      await ChildRunsTests.succeedAsync(host, MethodName.TeammateUpdate, new TeammateUpdateParams(ada.id, undefined, undefined, undefined, undefined,
        undefined, undefined, undefined, "plan", providerId).toJson());
      seen.push(ChildRunsTests.launchesOf(host));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada test it", null, null, [], [ada.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["open", "open", "cancelled"]), JSON.stringify(seen));
  }

  @TestMethod
  public async cancelsTheStillOpenSpawnOfACommandWhoseTurnEndedWhenItsTeammateIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", "Ada's role", providerId, Harness.Provider, null, null));
    ChildRunsTests.startOnce(host, "npm test", "Test");

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada test it", null, null, [], [ada.id]));
    await host.engine.waitForIdle();
    const afterEnd = ChildRunsTests.launchesOf(host);
    await ChildRunsTests.succeedAsync(host, MethodName.TeammateDelete, new TeammateIdParams(ada.id).toJson());

    Assert.areEqual(JSON.stringify(["open", "cancelled"]), JSON.stringify([afterEnd, ChildRunsTests.launchesOf(host)]));
  }

  @TestMethod
  public async cancelsTheSpawnOfAStartedCommandAsPlanFirstTurnsOnBeforeTheProviderIsToldToPlan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const seen: string[] = [];
    host.adapter.plansFirst = ids => {
      seen.push(`${ids.length} ${ChildRunsTests.launchesOf(host)}`);
      return Promise.resolve([]);
    };
    host.adapter.holdTurn = async request => {
      await host.engine.startCommandAsync(new CommandStartParams(ChildRunsTests.tokenOf(request), "npm test", "Test"));
      seen.push(ChildRunsTests.launchesOf(host));
      await ChildRunsTests.succeedAsync(host, MethodName.ChatSetPlanFirst, new ChatPlanFirstParams(chat.id, true).toJson());
    };

    await ChildRunsTests.sendToAsync(host, chat.id);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["open", "1 cancelled"]), JSON.stringify(seen));
  }

  @TestMethod
  public async keepsTheSpawnOfAStartedCommandOpenWhenItsTurnEndsOrItsCallsSignalAbortsAfterwardButCancelsItOnTheReplysStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const finished = await host.createChatAsync();
    const stopped = await host.createChatAsync();
    const call = new AbortController();
    host.adapter.holdTurn = async (request, signal) => {
      const token = ChildRunsTests.tokenOf(request);
      if (host.commands.signals.length === 0) {
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm run dev", "Dev"), call.signal);
        call.abort();
        return;
      }
      await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Test"));
      await ChildRunsTests.abortOf(signal);
    };

    await ChildRunsTests.sendToAsync(host, finished.id);
    await host.engine.waitForIdle();
    const afterEnd = ChildRunsTests.launchesOf(host);
    const reply = await ChildRunsTests.sendAsync(host, stopped);
    await host.until("the second command's start", () => host.commands.signals.length > 1);
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["open", "open,cancelled"]), JSON.stringify([afterEnd, ChildRunsTests.launchesOf(host)]));
  }

  @TestMethod
  public async refusesACommandFromATeammatesTurnThatStartedReadOnlyAfterItsChatModeIsLoosenedAskingNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.readOnlyModes = ["plan"];
    const chat = await host.createChatAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "plan"));
    const refusals: string[] = [];
    host.adapter.holdTurn = async request => {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "ask"));
      const refused = await Assert.throwsAsync(() => host.engine.startCommandAsync(new CommandStartParams(ChildRunsTests.tokenOf(request), "npm test", "Test")),
        ServiceException);
      refusals.push(`${refused.info.name} ${refused.info.message}`);
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada tidy", null, null, [], [ada.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`${ErrorCode.Unauthorized} ${Resources.commandReadOnly}`]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([0, 0]), JSON.stringify([host.commandCards.length, host.commands.started.length]));
  }

  private static async cancelAtCardAsync(host: CoreHost, chatId: string, answered: number, stops: Promise<unknown>[]): Promise<void> {
    await host.until("the command's card", () => host.commandCards.length > answered);
    const reply = (await host.messages.listAsync(new MessageListParams(chatId, null))).find(t => t.author === MessageAuthor.Provider);
    Assert.isDefined(reply, "The start has no reply to cancel.");
    stops.push(host.engine.cancelAsync(new MessageIdParams(reply.id)));
  }

  private static async respondInAsync(host: CoreHost, chatId: string, mode: string): Promise<void> {
    await host.answeredByAsync(chatId, new RequestedSettings("fake", null, null, null, mode), (await host.providerOfAsync()).id);
  }

  private static async saveModeAsync(host: CoreHost, chatId: string, mode: string | null): Promise<void> {
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chatId, await host.answererAsync(chatId), mode));
  }

  private static lastOf(cards: readonly Approval[]): Approval {
    const card = cards.at(-1);
    Assert.isDefined(card);
    return card;
  }

  private static startOnce(host: CoreHost, command: string, description: string): readonly BackgroundTask[] {
    const started: BackgroundTask[] = [];
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (started.length === 0 && !Object.isNull(token))
        started.push(await host.engine.startCommandAsync(new CommandStartParams(token, command, description)));
    };
    return started;
  }

  private static launchesOf(host: CoreHost): string {
    return host.commands.signals.map(t => t.aborted ? "cancelled" : "open").join(",");
  }

  private static tokenOf(request: TurnRequest): string {
    const token = SenderEnvironment.read(request.environment);
    Assert.isNotNull(token);
    return token;
  }

  private static async sendToAsync(host: CoreHost, chatId: string): Promise<MessageSendResult> {
    return host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Go", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async statesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT state FROM chatWakes ORDER BY id"))).map(t => t.readString("state")).join(",");
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static record(closed: string[], kind: string, ids: readonly string[]): Promise<void> {
    closed.push(`${kind} ${ids.join(",")}`);
    return Promise.resolve();
  }

  private static async replyAsync(host: CoreHost, chatId: string, kind: string): Promise<void> {
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Hi", null, null),
      new RequestedSettings(kind, null, null), (await host.providerOfAsync(kind)).id));
    await host.engine.waitForIdle();
  }

  private static async sessionsOfAsync(host: CoreHost, chatId: string, kind: string): Promise<string> {
    const ids = (await host.messages.listAsync(new MessageListParams(chatId, null)))
      .filter(t => t.provenance?.requested.kind === kind)
      .map(t => t.provenance?.nativeSessionId);
    return [...new Set(ids)].join(",");
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<void> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
  }
}
