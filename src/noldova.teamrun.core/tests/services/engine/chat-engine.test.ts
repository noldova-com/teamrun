/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, parse, sep } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CaptureOutcome, ChangeStatus, CompareMethod, CompareOutcome, PreviewOutcome, RestoreOutcome } from "@noldova/checkpoints.protocol";
import { ApprovalAsk, ApprovalsService, ChatEngine, QuestionAsk, RequestDispatcher, Resources, TurnDetail, TurnOutcome, TurnResult, TurnStart,
  UsageLimit } from "@noldova/teamrun.core";
import {
  Approval,
  AttachmentContent,
  AttachmentInput,
  ApprovalDecideParams,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalQuestion,
  ApprovalScope,
  ApprovalStatus,
  Chat,
  ChatCreateParams,
  ChatIdParams,
  type ChatMember,
  ChatMemberParams,
  ChatMoveParams,
  ChatRewindParams,
  ChatRewindResult,
  ChatRewoundPayload,
  type Department,
  DepartmentCreateParams,
  DepartmentMemberSetParams,
  DepartmentUpdateParams,
  DetailEventPayload,
  DetailKind,
  ErrorCode,
  FileChangeReader,
  EventName,
  Harness,
  HiddenRequest,
  Message,
  MessageAuthor,
  MessageIdParams,
  MessageListParams,
  MessageSendParams,
  MessageSendResult,
  MessageStatus,
  MethodName,
  ProjectFolderChange,
  Provenance,
  ProviderEnabledParams,
  ProviderIdParams,
  QuestionAnswer,
  QuestionOption,
  Request,
  RequestedSettings,
  MessageDetail,
  ObservedSettings,
  OrganizationChat,
  OrganizationParent,
  SubAgent,
  SubAgentStatus,
  type Teammate,
  TeammateCreateParams,
  TeammateIdParams,
  TeammatePlaceParams,
  WrittenImageReader,
  WrittenImageReadParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailingDelivery } from "../../fixtures/failing-delivery.fixture.js";
import { GitRepository } from "../../fixtures/git-repository.fixture.js";
import { FakeTurnToolSessions } from "../../fixtures/fake-turn-tool-sessions.fixture.js";
import { ImagePayload } from "../../fixtures/image-payload.fixture.js";
import { TreeChanges } from "../../fixtures/tree-changes.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class ChatEngineTests {
  @TestMethod
  public async persistsFileOnlyMessagesAndRestoresTheirReferencesAfterRewind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const result = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "", null, null, [new AttachmentInput("notes.txt", "text/plain", Buffer.from("durable file contents").toString("base64"), null)]),
      settings, (await host.providerOfAsync()).id));
    await host.runsEndAsync();
    const saved = (await host.messages.findAsync(result.sent.id))?.attachments[0];
    Assert.isDefined(saved);
    Assert.areEqual("durable file contents", readFileSync(saved.path, "utf8"));
    Assert.areEqual(saved.path, host.adapter.requests[0]?.attachments[0]?.path);
    Assert.isTrue(host.adapter.requests[0]?.prompt.includes(JSON.stringify(saved.path)) ?? false);
    const second = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Second", null, null),
      settings, (await host.providerOfAsync()).id));
    await host.runsEndAsync();
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "After rewind", null, null), settings, (await host.providerOfAsync()).id));
    await host.runsEndAsync();
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes(JSON.stringify(saved.path)) ?? false);
    Assert.areEqual("durable file contents", readFileSync(saved.path, "utf8"));
  }

  @TestMethod
  public async raisesTheRestrictionEpochOfOneChatOrOfEveryChatAndRaisesItBeforePlanFirstReadsAnyReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const start = host.engine.restrictionEpochOf(chat.id);
    Assert.areEqual(start, host.engine.restrictionEpochOf(other.id));

    host.engine.restrict(chat.id);
    const own = host.engine.restrictionEpochOf(chat.id);
    Assert.isTrue(own > start);
    Assert.areEqual(start, host.engine.restrictionEpochOf(other.id));

    host.engine.restrict(null);
    const everywhere = host.engine.restrictionEpochOf(other.id);
    Assert.isTrue(everywhere > start);
    Assert.isTrue(host.engine.restrictionEpochOf(chat.id) > own);
    Assert.areEqual(everywhere, host.engine.restrictionEpochOf(chat.id));

    host.engine.restrict(other.id);
    Assert.areEqual(everywhere, host.engine.restrictionEpochOf(chat.id));
    Assert.isTrue(host.engine.restrictionEpochOf(other.id) > everywhere);

    const planning = host.engine.planFirstAsync(chat.id);
    const raised = host.engine.restrictionEpochOf(chat.id);
    await planning;
    Assert.isTrue(raised > everywhere);
    Assert.areEqual(raised, host.engine.restrictionEpochOf(chat.id));

    await host.engine.forgetAsync([chat.id]);
    Assert.areEqual(everywhere, host.engine.restrictionEpochOf(chat.id));
  }

  @TestMethod
  public async discardsCopiesWhenTheMessageTransactionFails(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("CREATE TRIGGER reject_message BEFORE INSERT ON messages BEGIN SELECT RAISE(ABORT, 'fixture failure'); END"));
    const provider = await host.providerOfAsync();
    await Assert.throwsAsync(async () => host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "test", null, null, [new AttachmentInput("a.txt", "text/plain", "YQ==", null)]),
      new RequestedSettings("fake", null, null), provider.id)), Error);
    Assert.areEqual(0, readdirSync(join(host.directory.path, "attachments")).length);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesASendWhoseChatMovesToAnotherProjectWhileItIsPlanned(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.openProjectAsync("beta");
    const params = await ChatEngineTests.paramsAsync(host, chat.id, "Check");
    const listAsync = host.teammates.listAsync.bind(host.teammates);
    const moves: unknown[] = [];
    host.teammates.listAsync = async transaction => {
      if (moves.length === 0)
        moves.push(await host.chats.moveAsync(new ChatMoveParams(chat.id, other.id)));
      return listAsync(transaction);
    };

    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(params), ServiceException);

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, Resources.chatMovedWhileSent]), JSON.stringify([refused.info.name, refused.message]));
    Assert.areEqual(1, moves.length);
    Assert.areEqual(other.id, (await host.chats.findAsync(chat.id))?.projectId);
    Assert.areEqual(0, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesTheSecondOfTwoSendsThatBothFoundTheChatIdleWhileTheyWerePlanned(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await ChatEngineTests.paramsAsync(host, chat.id, "First");
    const second = await ChatEngineTests.paramsAsync(host, chat.id, "Second");
    const both = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const checks = { planned: 0 };
    host.adapter.holdTurn = () => gate.promise;
    const findOpenReplyAsync = host.messages.findOpenReplyAsync.bind(host.messages);
    host.messages.findOpenReplyAsync = async (chatId, transaction) => {
      const open = await findOpenReplyAsync(chatId, transaction);
      if (!Object.isUndefined(transaction) || checks.planned >= 2)
        return open;
      if (++checks.planned === 2)
        both.resolve();
      await both.promise;
      return open;
    };

    const outcomes = await Promise.all([first, second].map(params => host.engine.sendAsync(params).then(t => t.sent.details[0]?.text ?? null,
      (error: unknown) => error instanceof ServiceException ? [error.info.name, error.message] : String(error))));
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify(["First", [ErrorCode.Conflict, Resources.formatReplyInProgress(chat.title)]]), JSON.stringify(outcomes));
    Assert.areEqual("First", (await host.messages.listAsync(ChatEngineTests.list(chat.id))).filter(t => t.author === MessageAuthor.User)
      .map(t => t.details[0]?.text).join());
    Assert.areEqual(1, host.adapter.requests.length);
  }

  private static readonly accept: ApprovalOption = new ApprovalOption("accept", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once);
  private static readonly decline: ApprovalOption = new ApprovalOption("decline", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once);
  private static readonly ask: ApprovalAsk =
    new ApprovalAsk("req-1", ApprovalKind.Command, "commandExecution", "Run npm test", { command: "npm test" }, [ChatEngineTests.accept, ChatEngineTests.decline]);
  private static readonly keysAsk: ApprovalAsk = new ApprovalAsk("req-k", ApprovalKind.Tool, "terminal_write", "Sends hunter2",
    { tool: "terminal_write", input: { keys: "hunter2" } }, [
      new ApprovalOption("accept", "Allow once: type hunter2", ApprovalOutcome.Approved, ApprovalScope.Once, "Allow once"), ChatEngineTests.decline],
    false, new HiddenRequest("terminal_write", { tool: "terminal_write", input: { keys: "••••••••" } }));

  @TestMethod
  public async finalizesRepliesWhenEventDeliveryFailsAndReleasesTheProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const broken = FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageCreated)
          throw new Error("delivery failed");
      }
    });
    const fail = await ChatEngineTests.paramsAsync(host, chat.id, "Fail");
    await Assert.throwsAsync(() => host.engine.sendAsync(fail), Error);
    Assert.isNull(await host.messages.findOpenReplyAsync(chat.id));
    Assert.areEqual(MessageStatus.Failed, (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1)?.status);
    broken[Symbol.dispose]();
    const terminalDelivery = FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageUpdated)
          throw new Error("status delivery failed");
      }
    });
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fail status"));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), Error);
    Assert.areEqual(0, host.engine.activeRunCount);
    Assert.isNull(await host.messages.findOpenReplyAsync(chat.id));
    terminalDelivery[Symbol.dispose]();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Recover"));
    await host.engine.waitForIdle();
    Assert.areEqual(MessageStatus.Completed, (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1)?.status);
  }

  @TestMethod
  public async growsAStreamedDetailInPlace(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.detailTexts = [];
    host.adapter.streamedTexts = ["Hel", "Hello", "Hello world"];
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Stream"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));

    Assert.areEqual(1, reply?.details.length);
    Assert.areEqual("Hello world", reply?.details[0]?.text);
    Assert.areEqual(0, reply?.details[0]?.sequence);
    Assert.areEqual(1, host.listener.count(EventName.DetailAppended));
    Assert.areEqual(2, host.listener.count(EventName.DetailUpdated));
    const updated = host.listener.events.filter(t => t.name === EventName.DetailUpdated).map(t => DetailEventPayload.fromJson(t.payload).detail.text);
    Assert.areEqual("Hello,Hello world", updated.join(","));
  }

  @TestMethod
  public async routesOverlappingApprovalsByTheirOwnIdentifiers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.approvalAsks = ["first", "second"].map(t => new ApprovalAsk(
      t, ApprovalKind.Command, "command", t, null, [ChatEngineTests.accept, ChatEngineTests.decline]));
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask twice"));
    await host.until("both approvals", async () => (await host.approvals.listPendingAsync(ChatEngineTests.replyId(sent))).length === 2, host.runs());
    const pending = await host.approvals.listPendingAsync(ChatEngineTests.replyId(sent));
    const first = pending.find(t => t.summary === "first");
    const second = pending.find(t => t.summary === "second");
    Assert.isDefined(first);
    Assert.isDefined(second);
    await host.engine.decideAsync(new ApprovalDecideParams(second.id, "decline"));
    await host.until("the declined detail", async () => (await host.messages.findAsync(ChatEngineTests.replyId(sent)))?.details.some(t => t.text === "second: decline") ?? false,
      host.runs());
    Assert.areEqual(MessageStatus.AwaitingApproval, (await host.messages.findAsync(ChatEngineTests.replyId(sent)))?.status);
    await host.engine.decideAsync(new ApprovalDecideParams(first.id, "accept"));
    await host.engine.waitForIdle();
    const reply = await ChatEngineTests.replyOfAsync(host, sent);
    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.isTrue(reply.details.some(t => t.text === "first: accept"));
    Assert.areEqual(0, (await host.approvals.listPendingAsync(reply.id)).length);
  }

  @TestMethod
  public async allowsConcurrentChatsAndDeletesAndMovesBesideThemButKeepsRewindsExclusive(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const repository = new GitRepository(project.rootPath);
    repository.write("base.txt", "base\n");
    repository.commit();
    const index = readFileSync(join(project.rootPath, ".git", "index"));
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const [deleted, moved] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const other = await host.openProjectAsync("other");
    host.adapter.holdUntilAbort = true;
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, first.id, "Wait"));
    await host.adapter.requested(1);
    Assert.areEqual(1, host.adapter.requests.length);
    try {
      const overlap = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, second.id, "Overlap"));
      await host.adapter.requested(2);
      Assert.areEqual(2, host.adapter.requests.length);
      Assert.areEqual(2, host.engine.activeRunCount);
      repository.write("shared.txt", "shared edits\n");
      await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(sent)));
      Assert.areEqual(1, host.engine.activeRunCount);
      await host.chats.deleteAsync(new ChatIdParams(deleted.id));
      Assert.areEqual(other.id, (await host.chats.moveAsync(new ChatMoveParams(moved.id, other.id))).projectId);
      Assert.isNull(await host.chats.findAsync(deleted.id));
      const failure = await ChatEngineTests.rejection(host.engine.rewindAsync(new ChatRewindParams(first.id, sent.sent.id, true)));
      Assert.areEqual(ErrorCode.Conflict, failure.info.name);
      const outside = Resources.formatOutsideChanges(["shared.txt"]);
      Assert.isTrue((await host.messages.findAsync(ChatEngineTests.replyId(sent)))?.details.some(t => t.text === outside) ?? false);
      await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(overlap)));
      const during = await ChatEngineTests.paramsAsync(host, second.id, "During rewind");
      const rewind = host.engine.rewindAsync(new ChatRewindParams(first.id, sent.sent.id, true));
      const blocked = await ChatEngineTests.rejection(host.engine.sendAsync(during));
      Assert.areEqual(ErrorCode.Conflict, blocked.info.name);
      await rewind;
      Assert.isTrue(index.equals(readFileSync(join(project.rootPath, ".git", "index"))));
    }
    finally {
      await host.engine.shutdown();
    }
    host.adapter.holdUntilAbort = false;
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, second.id, "After"));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async completesRepliesWhenTheCheckpointsModuleFailsBeforeOrAfterTheProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "file.txt": "original\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.checkpoints.captureError = new Error("secret capture text");
    const before = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Before"));
    await host.engine.waitForIdle();
    host.checkpoints.captureError = null;
    host.checkpoints.compareError = new Error("secret compare text");
    host.adapter.writeFiles = { "file.txt": "changed\n" };
    const after = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "After"));
    await host.engine.waitForIdle();
    const kind = Resources.formatFailureKind(new Error());

    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(ChatEngineTests.replyId(before)))?.status);
    Assert.isNull(await host.messages.findCheckpointAsync(ChatEngineTests.replyId(before)));
    Assert.areEqual(Resources.formatCheckpointNotTakenNote(Resources.checkpointFailedReason), (await host.messages.findAsync(before.replies[0]?.id ?? String.empty))?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(ChatEngineTests.replyId(after)))?.status);
    Assert.isFalse(Object.isNull(await host.messages.findCheckpointAsync(ChatEngineTests.replyId(after))));
    Assert.isUndefined((await host.messages.findAsync(ChatEngineTests.replyId(after)))?.details.find(t => t.kind === DetailKind.FileChange));
    Assert.areEqual("changed\n", readFileSync(join(folder, "file.txt"), "utf8"));
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(host.log.lines.includes(Resources.formatCheckpointNotTaken(ChatEngineTests.replyId(before), kind)));
    Assert.isTrue(host.log.lines.includes(Resources.formatChangesNotCompared(ChatEngineTests.replyId(after), kind)));
    Assert.isFalse(host.log.lines.some(t => t.includes("secret")));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async takesEachRepliesCheckpointOfItsProjectsFolderByTheProjectsId(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "file.txt": "original\n" });
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);

    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hello"));
    await host.engine.waitForIdle();
    const capture = host.checkpoints.captures[0];

    Assert.areEqual(1, host.checkpoints.captures.length);
    Assert.areEqual(project.id, capture?.folder.identity);
    Assert.areEqual(folder, capture?.folder.path);
    Assert.areEqual(Resources.formatCheckpointLabel(ChatEngineTests.replyId(sent)), capture?.label);
    Assert.isFalse(Object.isNull(await host.messages.findCheckpointAsync(ChatEngineTests.replyId(sent))));
    Assert.isNull(await host.messages.findCheckpointAsync(sent.sent.id));
  }

  @TestMethod
  public async sendsAMessageAndCompletesTheReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hello"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));

    Assert.areEqual(MessageAuthor.User, result.sent.author);
    Assert.areEqual(0, result.sent.sequence);
    Assert.areEqual("Hello", result.sent.details[0]?.text);
    Assert.areEqual(MessageStatus.Pending, Listed.at(result.replies, 0).status);
    Assert.areEqual(result.sent.id, Listed.at(result.replies, 0).inReplyTo);
    Assert.areEqual(MessageStatus.Completed, reply?.status);
    Assert.areEqual("Working", reply?.details[0]?.text);
    Assert.areEqual("fake-large", reply?.provenance?.observed.model);
    Assert.areEqual("session-1", reply?.provenance?.nativeSessionId);
    Assert.isFalse(reply?.provenance?.resumedNativeSession === true);
    Assert.isFalse(Object.isNull(reply?.endedAt));
    Assert.areEqual(join(host.directory.path, "alpha"), host.adapter.requests[0]?.workingDirectory);
    Assert.areEqual(2, host.listener.count(EventName.MessageCreated));
    Assert.areEqual(1, host.listener.count(EventName.DetailAppended));
    Assert.isTrue(host.listener.count(EventName.MessageUpdated) >= 3);
    Assert.areEqual(0, host.engine.activeRunCount);
    Assert.isTrue((await host.context.database.changeFeed.readAfterAsync(0)).length >= 4);
  }

  @TestMethod
  public async resumesTheProvidersSessionOnTheNextMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();

    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();

    Assert.areEqual("session-1", host.adapter.requests[1]?.resumeNativeSessionId);
    Assert.isTrue((await host.messages.findAsync(ChatEngineTests.replyId(second)))?.provenance?.resumedNativeSession === true);
    Assert.areEqual(4, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
  }

  @TestMethod
  public async waitsForAnApprovalDecision(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.approvalAsk = ChatEngineTests.ask;
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Run the tests"));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const pending = (await host.approvals.listAsync(new ChatIdParams(chat.id)))[0];
    Assert.isFalse(Object.isUndefined(pending));
    if (Object.isUndefined(pending))
      return;
    const awaiting = await host.messages.findAsync(ChatEngineTests.replyId(result));
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(pending.id, "accept"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));
    const duplicate = await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(pending.id, "accept")), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, duplicate.info.name);

    Assert.areEqual(MessageStatus.AwaitingApproval, awaiting?.status);
    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    Assert.areEqual("accept", decided.decision);
    Assert.areEqual(MessageStatus.Completed, reply?.status);
    Assert.areEqual("decided accept", reply?.details[1]?.text);
    Assert.areEqual(1, host.listener.count(EventName.ApprovalCreated));
    Assert.areEqual(1, host.listener.count(EventName.ApprovalUpdated));
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async keepsAMessageStoppedBeforeItsProviderGotItWithACancelledReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = Promise.withResolvers<void>();
    host.adapter.runTurn = async (_request, _listener, signal) => {
      const stopped = new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      asked.resolve();
      await stopped;
      return new TurnResult(TurnOutcome.Interrupted, null, new ObservedSettings(null, null, null, null), null);
    };
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Keep me"));
    await asked.promise;
    const cancelled = await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(result)));
    const sent = await host.messages.findAsync(result.sent.id);

    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, "Keep me"]), JSON.stringify([cancelled.status, sent?.details.map(t => t.text).join("")]));
  }

  @TestMethod
  public async cancelsARunningReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Wait"));
    await host.until("the running reply's text", async () => (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details.length === 1, host.runs());
    const cancelled = await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(result)));

    Assert.areEqual(MessageStatus.Cancelled, cancelled.status);
    Assert.isFalse(Object.isNull(cancelled.endedAt));
    Assert.areEqual(1, cancelled.details.length);
    Assert.areNotEqual(DetailKind.Note, cancelled.details[0]?.kind);
    const again = host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(result)));
    Assert.areEqual(ErrorCode.Conflict, (await ChatEngineTests.rejection(again)).info.name);
  }

  @TestMethod
  public async cancelsAReplyThatIsAwaitingApproval(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.approvalAsk = ChatEngineTests.ask;
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Run the tests"));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const cancelled = await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(result)));
    const approval = await host.approvals.findAsync(host.listener.events.filter(t => t.name === EventName.ApprovalCreated).map(t => Approval.fromJson(t.payload).id)[0] ?? "");

    Assert.areEqual(MessageStatus.Cancelled, cancelled.status);
    Assert.areEqual(ApprovalStatus.Cancelled, approval?.status);
    Assert.areEqual(0, (await host.approvals.listAsync(new ChatIdParams(chat.id))).length);
  }

  @TestMethod
  public async recordsFailedAndThrowingTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = "quota exhausted";
    const failed = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "One"));
    await host.engine.waitForIdle();
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.error = null;
    host.adapter.failWith = new Error("boom");
    const thrown = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Two"));
    await host.engine.waitForIdle();
    host.adapter.failWith = "text failure";
    const plain = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Three"));
    await host.engine.waitForIdle();

    const failedReply = await host.messages.findAsync(ChatEngineTests.replyId(failed));
    const thrownReply = await host.messages.findAsync(ChatEngineTests.replyId(thrown));

    Assert.areEqual(MessageStatus.Failed, failedReply?.status);
    Assert.areEqual("The provider's turn failed: quota exhausted", failedReply?.details[1]?.text);
    Assert.areEqual(DetailKind.Error, failedReply?.details[1]?.kind);
    Assert.areEqual(MessageStatus.Failed, thrownReply?.status);
    Assert.areEqual("The provider's turn failed: boom", thrownReply?.details[0]?.text);
    Assert.areEqual("The provider's turn failed: text failure", (await host.messages.findAsync(ChatEngineTests.replyId(plain)))?.details[0]?.text);
  }

  @TestMethod
  public async logsEachFailedReplyByItsProviderAndKindButNeverItsText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const prompt = "Summarize the plan in secret.md";
    host.adapter.outcome = TurnOutcome.Failed;
    host.adapter.error = prompt;
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "One", null, null), new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.error = null;
    host.adapter.failWith = Object.assign(new TypeError(prompt), { code: "ERR_PROVIDER" });
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Two", null, null), new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    host.adapter.failWith = prompt;
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Three"));
    await host.engine.waitForIdle();
    const usual = await host.providerOfAsync();

    const named = `A reply from fake with the provider ending in "${provider.id.slice(-Resources.loggedIdLength)}" ended in an error`;
    Assert.areEqual([
      `${named}: the provider reported a failed turn.`,
      `${named}: TypeError ERR_PROVIDER.`,
      `A reply from fake with the provider ending in "${usual.id.slice(-Resources.loggedIdLength)}" ended in an error: string.`
    ].join("\n"), host.log.lines.filter(t => t.startsWith("A reply from")).join("\n"));
    Assert.isFalse(host.log.lines.some(t => t.includes(prompt) || t.includes(provider.id) || t.includes(usual.id)));
  }

  @TestMethod
  public async logsAFailedReplyEvenWhenPublishingItsFailureThrows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    host.adapter.failWith = new TypeError("Summarize the plan in secret.md");
    FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageUpdated && Message.fromJson(event.payload).status === MessageStatus.Failed)
          throw new RangeError("The window is gone.");
      }
    });

    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "One", null, null), new RequestedSettings("fake", null, null), provider.id));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), RangeError);

    Assert.areEqual(`A reply from fake with the provider ending in "${provider.id.slice(-Resources.loggedIdLength)}" ended in an error: TypeError.`,
      host.log.lines.filter(t => t.startsWith("A reply from")).join("\n"));
  }

  @TestMethod
  public async givesTheOrganizationRoleLineToTheChatsTeammateAloneBeforeTheWholeMessageWithItsAttachmentReadingNoMentionsOrIds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const grokProvider = await host.createProviderAsync("fake", "Grok");
    const benProvider = await host.createProviderAsync("fake", "Ben");
    const grok = await host.teammates.createAsync(new TeammateCreateParams("Grok", null, grokProvider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, benProvider.id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, grok.id, OrganizationParent.person, 0));
    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, grok.id));

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Grok @Ben look", null, null,
      [new AttachmentInput("notes.txt", "text/plain", Buffer.from("notes").toString("base64"), null)], [grok.id, ben.id]));
    await host.engine.waitForIdle();
    const sent = await host.messages.findAsync(result.sent.id);
    const prompt = host.adapter.requests[0]?.prompt ?? String.empty;
    const role = Resources.formatOrganizationRole(Resources.organizationNoDepartment, Resources.organizationReportsToPerson, []);

    Assert.areEqual(grokProvider.id, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.isTrue(prompt.includes(Resources.formatOrganizationRolePrompt(role, "@Grok @Ben look")));
    Assert.isTrue(prompt.includes(JSON.stringify(sent?.attachments[0]?.path ?? "missing")));
    Assert.areEqual("@Grok @Ben look:", `${sent?.details[0]?.text ?? "missing"}:${sent?.mentions.map(t => t.teammateId).join(",") ?? "missing"}`);
    Assert.isFalse((await host.messages.listAsync(new MessageListParams(chat.id, null))).some(t => t.teammateId === ben.id));
  }

  @TestMethod
  public async tellsADepartmentsLeaderAndMemberTheirPlaceAndWhomTheyReportToAndReopensATeammatesChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const leadProvider = await host.createProviderAsync("fake", "Lead");
    const memberProvider = await host.createProviderAsync("fake", "Member");
    const lead = await host.teammates.createAsync(new TeammateCreateParams("Lead", null, leadProvider.id, Harness.Provider, null, null));
    const member = await host.teammates.createAsync(new TeammateCreateParams("Member", null, memberProvider.id, Harness.Provider, null, null));
    const design = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "Design", type, OrganizationParent.person));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, lead.id, design.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, member.id, design.id));
    await host.organization.updateAsync(new DepartmentUpdateParams(Resources.defaultOrganizationId, design.id, undefined, lead.id));
    const leadChat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, lead.id));
    const memberChat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, member.id));
    const reopened = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, member.id));

    await host.engine.sendAsync(new MessageSendParams(leadChat.id, "@Lead Status?", null, null, [], [lead.id]));
    await host.engine.sendAsync(new MessageSendParams(memberChat.id, "@Member Status?", null, null, [], [member.id]));
    await host.engine.waitForIdle();
    const promptOf = (providerId: string): string => host.adapter.requests.find(t => t.provider?.id === providerId)?.prompt ?? String.empty;

    Assert.areEqual(memberChat.id, reopened.id);
    Assert.isTrue(promptOf(leadProvider.id).includes(Resources.formatOrganizationRole(Resources.formatOrganizationLeader("Design"),
      Resources.organizationReportsToPerson, ["Member"])));
    Assert.isTrue(promptOf(memberProvider.id).includes(Resources.formatOrganizationRole(Resources.formatOrganizationMember("Design"), "Lead", [])));
  }

  @TestMethod
  public async namesEveryTeammateWhoseManagerTheTeammateIsByTheDepartmentItLeadsOrSitsIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const type = await host.typeAsync();
    const opusProvider = await host.createProviderAsync("fake", "Opus");
    const bobProvider = await host.createProviderAsync("fake", "Bob");
    const otherProvider = await host.createProviderAsync("fake", "Other");
    const make = (name: string, providerId: string): Promise<Teammate> =>
      host.teammates.createAsync(new TeammateCreateParams(name, null, providerId, Harness.Provider, null, null));
    const opus = await make("Opus", opusProvider.id);
    const mia = await make("Mia", otherProvider.id);
    const sam = await make("Sam", otherProvider.id);
    const uma = await make("Uma", otherProvider.id);
    const ann = await make("Ann", otherProvider.id);
    const bob = await make("Bob", bobProvider.id);
    const cal = await make("Cal", otherProvider.id);
    const fay = await make("Fay", otherProvider.id);
    const gus = await make("Gus", otherProvider.id);
    const lee = await make("Lee", otherProvider.id);
    const tom = await make("Tom", otherProvider.id);
    const eve = await make("Eve", otherProvider.id);
    const organizationId = Resources.defaultOrganizationId;
    const create = (name: string, parent: OrganizationParent, leaderId?: string): Promise<Department> =>
      host.organization.createAsync(new DepartmentCreateParams(organizationId, name, type, parent, leaderId));
    const add = (teammate: Teammate, department: Department): Promise<boolean> =>
      host.organization.setMemberAsync(new DepartmentMemberSetParams(organizationId, teammate.id, department.id));
    const core = await create("Core", OrganizationParent.person, opus.id);
    await add(mia, core);
    await add(uma, await create("Ops", OrganizationParent.department(core.id), sam.id));
    await add(bob, await create("Devs", OrganizationParent.teammate(opus.id), ann.id));
    const research = await create("Research", OrganizationParent.teammate(opus.id));
    await add(fay, research);
    await add(gus, research);
    await add(tom, await create("Lab", OrganizationParent.department(research.id), lee.id));
    await host.organization.placeAsync(new TeammatePlaceParams(organizationId, eve.id, OrganizationParent.teammate(opus.id), 0));
    await host.organization.placeAsync(new TeammatePlaceParams(organizationId, cal.id, OrganizationParent.teammate(bob.id), 0));
    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(organizationId, opus.id));
    const bobChat = await host.engine.openOrganizationChatAsync(new OrganizationChat(organizationId, bob.id));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Opus ask your agents", null, null, [], [opus.id]));
    await host.engine.sendAsync(new MessageSendParams(bobChat.id, "@Bob ask yours", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const promptOf = (providerId: string): string => host.adapter.requests.find(t => t.provider?.id === providerId)?.prompt ?? String.empty;
    const prompt = promptOf(opusProvider.id);
    const organization = await host.organization.findAsync(organizationId);
    const reports = (await host.teammates.listAsync()).filter(t => organization?.managerOf(t.id) === opus.id).map(t => t.name);

    Assert.isTrue(prompt.includes(Resources.formatOrganizationRole(Resources.formatOrganizationLeader("Core"), Resources.organizationReportsToPerson, [
      Resources.formatOrganizationDepartmentReport("Devs", "Ann"), "Eve", Resources.formatOrganizationUnledReport("Research", ["Fay", "Gus"]),
      Resources.formatOrganizationDepartmentReport("Lab", "Lee"), "Mia", Resources.formatOrganizationDepartmentReport("Ops", "Sam")])));
    Assert.areEqual("Ann Eve Fay Gus Lee Mia Sam", reports.join(" "));
    Assert.isTrue(promptOf(bobProvider.id).includes(Resources.formatOrganizationRole(Resources.formatOrganizationMember("Devs"), "Ann", ["Cal"])));
  }

  @TestMethod
  public async givesNoOrganizationRoleLineToATeammateOutsideTheOrganization(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync("fake", "Grok");
    const grok = await host.teammates.createAsync(new TeammateCreateParams("Grok", null, provider.id, Harness.Provider, null, null));
    const chat = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, grok.id));

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Grok look", null, null, [], [grok.id]));
    await host.engine.waitForIdle();

    Assert.isFalse((host.adapter.requests[0]?.prompt ?? "missing").includes(Resources.formatOrganizationRole(Resources.organizationNoDepartment,
      Resources.organizationReportsToPerson, [])));
    Assert.isTrue((host.adapter.requests[0]?.prompt ?? String.empty).includes("look"));
    Assert.isNull((await host.messages.findAsync(result.sent.id))?.details[0]?.payload ?? null);
  }

  @TestMethod
  public async runsTheGroupsOtherRepliesWhenOneReplysFailureEscapes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    host.adapter.steps = [(): void => {
      if (host.adapter.requests.length === 1)
        throw new TypeError("Ana's turn broke.");
    }];
    FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageUpdated && Message.fromJson(event.payload).status === MessageStatus.Failed)
          throw new RangeError("The window is gone.");
      }
    });

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana @Ben go", null, null, [], [ana.id, ben.id]));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), RangeError);
    const [failed, answered] = await Promise.all(result.replies.map(t => host.messages.findAsync(t.id)));

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual([ana.id, ben.id].join(), [failed?.teammateId, answered?.teammateId].join());
    Assert.areEqual(MessageStatus.Failed, failed?.status);
    Assert.areEqual(Resources.formatTurnFailed("Ana's turn broke."), failed?.details.at(-1)?.text);
    Assert.areEqual(MessageStatus.Completed, answered?.status);
  }

  @TestMethod
  public async failsAReplyAsNotFoundWhenItsChatIsGoneBeforeItsTurnAndClosesTheGroup(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    const findAsync = host.chats.findAsync.bind(host.chats);
    let gone = false;
    host.chats.findAsync = async (id, transaction) => gone && id === chat.id ? null : await findAsync(id, transaction);
    host.adapter.steps = [(): void => {
      gone = true;
    }];

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana @Ben go", null, null, [], [ana.id, ben.id]));
    const thrown = await Assert.throwsAsync(() => host.engine.waitForIdle(), ServiceException);
    gone = false;
    const first = result.replies[0];
    const second = result.replies[1];
    Assert.isDefined(first);
    Assert.isDefined(second);
    const answered = await host.messages.findAsync(first.id);
    const failed = await host.messages.findAsync(second.id);
    Assert.isNotNull(answered);
    Assert.isNotNull(failed);
    const note = failed.details.at(-1);
    Assert.isDefined(note);

    Assert.areEqual(ErrorCode.NotFound, thrown.info.name);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual([ana.id, ben.id].join(), [answered.teammateId, failed.teammateId].join());
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Failed].join(), [answered.status, failed.status].join());
    Assert.areEqual(Resources.chatNotFound, note.text);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async keepsAReplyStoppedWhileItsTurnIsPreparedCancelledWhenThePreparationFails(): Promise<void> {
    const stops: Promise<unknown>[] = [];
    let chatId = String.empty;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => {
      stops.push(host.engine.cancelChatAsync(new ChatIdParams(chatId)).catch((error: unknown) => error));
      return Promise.reject(new RangeError("The command settings are locked."));
    });
    chatId = (await host.createChatAsync()).id;

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chatId, "One"));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), RangeError);
    const stopped = await Promise.all(stops);
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);

    Assert.areEqual(1, stopped.length);
    Assert.isTrue(stopped[0] instanceof RangeError);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, reply?.status);
    Assert.areEqual(`${DetailKind.Error} The command settings are locked.`, reply?.details.map(t => `${t.kind} ${t.text}`).join());
  }

  @TestMethod
  public async failsAReplyWhosePreparationThrowsAValueThatIsNotAnErrorWithThatValuesText(): Promise<void> {
    const failure = "The command settings are locked.";
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => {
      throw failure;
    });
    const chat = await host.createChatAsync();

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "One"));
    const ended = await host.engine.waitForIdle().then(() => null, (error: unknown) => error);
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);

    Assert.areEqual(failure, ended);
    Assert.areEqual(MessageStatus.Failed, reply?.status);
    Assert.areEqual(`${DetailKind.Error} ${failure}`, reply?.details.map(t => `${t.kind} ${t.text}`).join());
  }

  @TestMethod
  public async closesAReplysToolsBeforeNotingItsUsageLimitAndWhenThatFails(): Promise<void> {
    const tools = new FakeTurnToolSessions();
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, undefined, tools);
    const chat = await host.createChatAsync();
    host.adapter.limits.set((await host.providerOfAsync()).id, new UsageLimit(null));
    const endsWhenNoted: number[] = [];
    host.planUsage.list = (): never => {
      endsWhenNoted.push(tools.opened[0]?.ends ?? 0);
      throw new RangeError("The plan usage is unreadable.");
    };

    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "One"));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), RangeError);

    Assert.areEqual(1, tools.opened.length);
    Assert.areEqual(1, endsWhenNoted.at(-1));
    Assert.areEqual(1, tools.opened[0]?.ends);
  }

  @TestMethod
  public async runsTheGroupsOtherRepliesWhenWritingOneReplysFailureAlsoFails(): Promise<void> {
    let reads = 0;
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => {
      reads += 1;
      return reads === 1 ? Promise.reject(new TypeError("The command settings are locked.")) : Promise.resolve(null);
    });
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageUpdated && Message.fromJson(event.payload).status === MessageStatus.Failed)
          throw new RangeError("The window is gone.");
      }
    });

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana @Ben go", null, null, [], [ana.id, ben.id]));
    await Assert.throwsAsync(() => host.engine.waitForIdle(), TypeError);
    const [failed, answered] = await Promise.all(result.replies.map(t => host.messages.findAsync(t.id)));

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual([ana.id, ben.id].join(), [failed?.teammateId, answered?.teammateId].join());
    Assert.areEqual(MessageStatus.Failed, failed?.status);
    Assert.areEqual(MessageStatus.Completed, answered?.status);
  }

  @TestMethod
  public async logsAReplyFailedBeforeItsRunByItsKindButNeverTheErrorsText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const prompt = "Summarize the plan in secret.md";
    FailingDelivery.on(host.events, {
      onEvent: event => {
        if (event.name === EventName.MessageCreated)
          throw new RangeError(prompt);
      }
    });

    const fail = await ChatEngineTests.paramsAsync(host, chat.id, "Fail");
    await Assert.throwsAsync(() => host.engine.sendAsync(fail), RangeError);

    Assert.areEqual(MessageStatus.Failed, (await host.messages.listAsync(new MessageListParams(chat.id, null))).at(-1)?.status);
    Assert.areEqual(`A reply from fake with the provider ending in "${(await host.providerOfAsync()).id.slice(-Resources.loggedIdLength)}" ended in an error: RangeError.`,
      host.log.lines.join("\n"));
  }

  @TestMethod
  public async recordsAnInterruptedTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.outcome = TurnOutcome.Interrupted;

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "One"));
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Interrupted, (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.status);
  }

  @TestMethod
  public async rejectsASecondMessageWhileAReplyIsOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();

    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    const failure = await ChatEngineTests.rejection(host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second")));
    await host.engine.shutdown();

    Assert.areEqual(ErrorCode.Conflict, failure.info.name);
    Assert.areEqual(0, host.engine.activeRunCount);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.listAsync(ChatEngineTests.list(chat.id)))[1]?.status);
  }

  @TestMethod
  public async rejectsAnUnknownChatAndAChatWhereNoTeammateAnswersStoringAndRunningNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const missing = await ChatEngineTests.rejection(host.engine.sendAsync(new MessageSendParams("nope", "Hi", null, null)));
    const nobody = await ChatEngineTests.rejection(host.engine.sendAsync(new MessageSendParams(chat.id, "Hi", null, null)));

    Assert.areEqual(ErrorCode.NotFound, missing.info.name);
    Assert.areEqual([ErrorCode.InvalidParams, Resources.teammateRequired, chat.id].join("|"),
      [nobody.info.name, nobody.info.message, ...nobody.info.arguments].join("|"));
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async sendsThroughAProviderAndResumesOnlyThatProvidersSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();

    const first = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hi", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Again", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(provider.id, (await host.messages.findAsync(ChatEngineTests.replyId(first)))?.provenance?.providerId);
    Assert.areEqual(provider.id, host.adapter.requests[0]?.provider?.id);
    Assert.isNull(host.adapter.requests[1]?.resumeNativeSessionId);
  }

  @TestMethod
  public async failsWhenTheProjectRowIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("PRAGMA foreign_keys = OFF"));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM projects"));

    const failure = await ChatEngineTests.rejection(host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hi")));

    Assert.areEqual(ErrorCode.NotFound, failure.info.name);
  }

  @TestMethod
  public async takesOnlyAnswersThatFitTheQuestionsAndKeepsNoneToASecretQuestion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionAsk = new QuestionAsk("req-q", "AskUserQuestion", [
      new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Desktop app", "The window"), new QuestionOption("Web", "A browser")],
        false, false, false),
      new ApprovalQuestion("parts", "Parts", "Which parts?", [new QuestionOption("Attachments", "Files"), new QuestionOption("Slash commands", "Commands")],
        true, false, false),
      new ApprovalQuestion("token", "Token", "Which token?", [], false, true, true)
    ]);
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const approval = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
    const refused = async (optionId: string, answers: readonly QuestionAnswer[] | null): Promise<string> =>
      (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(approval.id, optionId, answers)), ServiceException)).info.name;
    const answers = [new QuestionAnswer("platform", ["Desktop app"], null), new QuestionAnswer("parts", ["Attachments", "Slash commands"], null),
      new QuestionAnswer("token", [], "s3cret")];

    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, null));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, []));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.skipOptionId, answers));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, [new QuestionAnswer("size", ["Big"], null)]));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId,
      [Listed.at(answers, 0), new QuestionAnswer("platform", ["Web"], null)]));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, [new QuestionAnswer("platform", ["Phone"], null)]));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, [new QuestionAnswer("platform", ["Desktop app", "Web"], null)]));
    Assert.areEqual(ErrorCode.InvalidParams, await refused(Resources.answerOptionId, [new QuestionAnswer("platform", [], "Phone")]));
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(approval.id))?.status);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, answers));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));

    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    Assert.areEqual("platform,parts", decided.answers?.map(t => t.questionId).join(","));
    Assert.areEqual("platform,parts", (await host.approvals.findAsync(approval.id))?.answers?.map(t => t.questionId).join(","));
    Assert.isFalse(JSON.stringify((await host.approvals.findAsync(approval.id))?.toJson()).includes("s3cret"));
    const published = host.listener.events.filter(t => t.name === EventName.ApprovalUpdated).map(t => Approval.fromJson(t.payload));
    Assert.areEqual("platform,parts", published.at(-1)?.answers?.map(t => t.questionId).join(","));
    Assert.isFalse(published.some(t => JSON.stringify(t.toJson()).includes("s3cret")));
    Assert.areEqual(`answered ${JSON.stringify(answers.map(t => t.toJson()))}`, reply?.details.at(-1)?.text);
    Assert.areEqual(approval.id, (await host.approvals.listAsync(new ChatIdParams(chat.id))).map(t => t.id).join(","));
  }

  @TestMethod
  public async queuesAnswersGivenWhileThePostingTurnRunsAndSendsEachAsTheNextMessageOnceTheTurnBeforeEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const turn = Promise.withResolvers<void>();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1"), ChatEngineTests.posted("msg-2")];
    host.adapter.formatQuestionReply = (replyTo, question, answer) => `reply ${replyTo}: ${question} = ${answer}`;
    host.adapter.holdTurn = () => turn.promise;
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 2);
    const first = Listed.at(posted, 0);
    const second = Listed.at(posted, 1);

    Assert.areEqual(ApprovalKind.Question, first.kind);
    Assert.areEqual("request_user_input_async", first.nativeKind);
    Assert.areEqual("Which platform?\nPick one", first.summary);
    Assert.areEqual(JSON.stringify([{ replyTo: "msg-1" }, { replyTo: "msg-2" }]), JSON.stringify([first.payload, second.payload]));
    Assert.areEqual(MessageStatus.Running, (await host.messages.findAsync(Listed.at(result.replies, 0).id))?.status);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(first.id, Resources.answerOptionId,
      [new QuestionAnswer("0", ["Desktop app"], "and the web"), new QuestionAnswer("1", [], "Nothing")]));
    await host.engine.decideAsync(new ApprovalDecideParams(second.id, Resources.answerOptionId, [new QuestionAnswer("1", [], "Later")]));
    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    Assert.areEqual(2, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
    Assert.areEqual(1, host.adapter.requests.length);

    host.adapter.questionPosts = [];
    turn.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual(6, messages.length);
    Assert.areEqual([MessageStatus.Completed, MessageStatus.Completed, MessageStatus.Completed].join(), [messages[1], messages[3], messages[5]].map(t => t?.status).join());
    Assert.areEqual(MessageAuthor.User, messages[2]?.author);
    Assert.areEqual("> Which platform?\n> Pick one\n\nDesktop app, and the web\n\n> Anything else?\n\nNothing", messages[2]?.details[0]?.text);
    Assert.isTrue(host.adapter.requests[1]?.prompt.endsWith("reply msg-1: Which platform?\nPick one = Desktop app, and the web\nreply msg-1: Anything else? = Nothing") ?? false);
    Assert.areEqual("> Anything else?\n\nLater", messages[4]?.details[0]?.text);
    Assert.isTrue(host.adapter.requests[2]?.prompt.endsWith("reply msg-2: Anything else? = Later") ?? false);
    Assert.areEqual(ApprovalStatus.Approved, (await host.approvals.findAsync(first.id))?.status);
    Assert.areEqual(JSON.stringify([{ replyTo: "msg-1" }, { replyTo: "msg-2" }]),
      JSON.stringify((await Promise.all([first.id, second.id].map(t => host.approvals.findAsync(t)))).map(t => t?.payload)));
    Assert.areEqual(0, (await host.approvals.listUnsentAnswersAsync()).length);
  }

  @TestMethod
  public async keepsAPostedQuestionOpenAfterItsTurnEndsAndSendsAnAnswerToItAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);

    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(Listed.at(result.replies, 0).id))?.status);
    Assert.areEqual(ApprovalStatus.Pending, approval.status);
    host.adapter.questionPosts = [];
    await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual("> Which platform?\n> Pick one\n\nWeb", messages[2]?.details[0]?.text);
    Assert.isTrue(host.adapter.requests[1]?.prompt.endsWith("> Which platform?\n> Pick one\n\nWeb") ?? false);
    Assert.areEqual(4, messages.length);
    Assert.areEqual(MessageStatus.Completed, messages[3]?.status);
  }

  @TestMethod
  public async sendsAnAnswerToAPostedQuestionToTheTeammateThatAskedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Ask me", null, null, [], [], alice.id));
    await host.engine.waitForIdle();
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);
    host.adapter.questionPosts = [];

    await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual(4, messages.length);
    Assert.areEqual(alice.id, messages[3]?.teammateId);
    Assert.areEqual(MessageStatus.Completed, messages[3]?.status);
  }

  @TestMethod
  public async closesASkippedPostedQuestionAndSendsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);

    const skipped = await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.skipOptionId));
    await host.engine.waitForIdle();

    Assert.areEqual(ApprovalStatus.Denied, skipped.status);
    Assert.areEqual(ApprovalStatus.Denied, (await host.approvals.findAsync(approval.id))?.status);
    Assert.areEqual(2, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(ErrorCode.Conflict,
      (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.skipOptionId)), ServiceException)).info.name);
  }

  @TestMethod
  public async cancelsTheOpenPostedQuestionsOfAStoppedReplyAndStillSendsAnAnswerGivenBeforeTheStop(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1"), ChatEngineTests.posted("msg-2")];
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 2);
    const answered = Listed.at(posted, 0);
    const open = Listed.at(posted, 1);
    await host.engine.decideAsync(new ApprovalDecideParams(answered.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    host.adapter.questionPosts = [];
    host.adapter.holdUntilAbort = false;

    await host.engine.cancelAsync(new MessageIdParams(Listed.at(result.replies, 0).id));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(open.id))?.status);
    Assert.areEqual(ApprovalStatus.Approved, (await host.approvals.findAsync(answered.id))?.status);
    Assert.areEqual(MessageStatus.Cancelled, messages[1]?.status);
    Assert.areEqual("> Which platform?\n> Pick one\n\nWeb", messages[2]?.details[0]?.text);
    Assert.areEqual(4, messages.length);
  }

  @TestMethod
  public async dropsThePostedQuestionsOfADeletedChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    Assert.isNull(await host.approvals.findAsync(approval.id));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId,
      [new QuestionAnswer("0", ["Web"], null)])), ServiceException)).info.name);
    await host.engine.waitForIdle();
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async logsAnAnswerToAPostedQuestionItCouldntSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    await host.engine.waitForIdle();
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);
    await host.providers.setEnabledAsync(new ProviderEnabledParams((await host.providerOfAsync()).id, false));
    const logged = Resources.formatQuestionReplyNotSent(chat.id, "ServiceException");

    const decided = await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    await host.until("the reply-not-sent line", () => host.log.lines.includes(logged));

    Assert.areEqual(ApprovalStatus.Approved, decided.status);
    Assert.areEqual(2, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async neitherKeepsNorSendsTheAnswerToASecretPostedQuestion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const turn = Promise.withResolvers<void>();
    host.adapter.questionPosts = [ChatEngineTests.postedSecret("msg-1"), ChatEngineTests.postedSecret("msg-2")];
    host.adapter.formatQuestionReply = (replyTo, question, answer) => `reply ${replyTo}: ${question} = ${answer}`;
    host.adapter.holdTurn = () => turn.promise;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 2);
    const first = Listed.at(posted, 0);
    const second = Listed.at(posted, 1);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(first.id, Resources.answerOptionId,
      [new QuestionAnswer("0", ["Web"], null), new QuestionAnswer("1", [], "hunter2")]));
    const secretOnly = await host.engine.decideAsync(new ApprovalDecideParams(second.id, Resources.answerOptionId, [new QuestionAnswer("1", [], "hunter2")]));

    host.adapter.questionPosts = [];
    turn.resolve();
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual("0", decided.answers?.map(t => t.questionId).join(","));
    Assert.areEqual("0", (await host.approvals.findAsync(first.id))?.answers?.map(t => t.questionId).join(","));
    Assert.areEqual(0, secretOnly.answers?.length);
    Assert.areEqual(JSON.stringify({ replyTo: "msg-2" }), JSON.stringify(secretOnly.payload));
    Assert.areEqual(4, messages.length);
    Assert.areEqual("> Which platform?\n> Pick one\n\nWeb", messages[2]?.details[0]?.text);
    Assert.isFalse(host.adapter.requests.some(t => t.prompt.includes("hunter2")));
  }

  @TestMethod
  public async keepsAnAnswerQueuedAtQuitUnsentAndSendsItAfterTheNextStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    host.adapter.formatQuestionReply = (replyTo, question, answer) => `reply ${replyTo}: ${question} = ${answer}`;
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);
    const decided = await host.engine.decideAsync(new ApprovalDecideParams(approval.id, Resources.answerOptionId, [new QuestionAnswer("0", ["Web"], null)]));
    host.adapter.questionPosts = [];
    host.adapter.holdUntilAbort = false;

    await host.engine.shutdown();

    Assert.areEqual(JSON.stringify({ replyTo: "msg-1", answerUnsent: true }), JSON.stringify(decided.payload));
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(2, (await host.messages.listAsync(ChatEngineTests.list(chat.id))).length);
    Assert.areEqual(approval.id, (await host.approvals.listUnsentAnswersAsync()).map(t => t.id).join(","));
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);

    await engine.reconcileAsync();
    await host.adapter.requested(2);
    await engine.waitForIdle();
    const messages = await host.messages.listAsync(ChatEngineTests.list(chat.id));

    Assert.areEqual("> Which platform?\n> Pick one\n\nWeb", messages[2]?.details[0]?.text);
    Assert.isTrue(host.adapter.requests[1]?.prompt.endsWith("reply msg-1: Which platform?\nPick one = Web") ?? false);
    Assert.areEqual(MessageStatus.Completed, messages[3]?.status);
    Assert.areEqual(JSON.stringify({ replyTo: "msg-1" }), JSON.stringify((await host.approvals.findAsync(approval.id))?.payload));
    Assert.areEqual(0, (await host.approvals.listUnsentAnswersAsync()).length);
  }

  @TestMethod
  public async keepsPostedQuestionsOpenWhenItMarksAReplyAnEarlierRuntimeLeftOpenInterrupted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.questionPosts = [ChatEngineTests.posted("msg-1")];
    host.adapter.holdUntilAbort = true;
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Ask me"));
    const posted = await ChatEngineTests.postsAsync(host, chat.id, 1);
    const approval = Listed.at(posted, 0);
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);
    const reply = Listed.at(result.replies, 0);

    await engine.reconcileAsync();

    Assert.areEqual(MessageStatus.Interrupted, (await host.messages.findAsync(reply.id))?.status);
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(approval.id))?.status);
    host.adapter.holdUntilAbort = false;
    await host.engine.cancelAsync(new MessageIdParams(reply.id));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async decidesApprovalsWithValidation(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hi"));
    await host.engine.waitForIdle();
    const orphan = new Approval("apr-1", ChatEngineTests.replyId(result), ApprovalKind.Tool, "Bash", "Run", null,
      [ChatEngineTests.accept], ApprovalStatus.Pending, null, "t", null);
    await host.approvals.insertAsync(orphan);

    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(orphan.id, "accept")), ServiceException)).info.name);
    Assert.areEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(orphan.id))?.status);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams("nope", "accept")), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(orphan.id, "accept")), ServiceException)).info.name);
    const fresh = new Approval("apr-2", ChatEngineTests.replyId(result), ApprovalKind.Tool, "Bash", "Run", null,
      [ChatEngineTests.accept], ApprovalStatus.Pending, null, "t", null);
    await host.approvals.insertAsync(fresh);
    Assert.areEqual(ErrorCode.InvalidParams, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(fresh.id, "mystery")), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.InvalidParams, (await Assert.throwsAsync(() => host.engine.decideAsync(new ApprovalDecideParams(fresh.id, "accept", [new QuestionAnswer("q", ["Yes"], null)])),
      ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await ChatEngineTests.rejection(host.engine.cancelAsync(new MessageIdParams("nope")))).info.name);
  }

  @TestMethod
  public async givesEveryWindowAndAReloadTheKeysOfAWaitingRequestFromTheStoredRequestAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using window = await TestDatabase.openAsync(host.directory.path);
    const approval = await ChatEngineTests.keysAskedAsync(host, chat.id);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM __changes"));

    const reloaded = await host.approvals.listAsync(new ChatIdParams(chat.id));
    const second = await new ApprovalsService(window).listPendingAllAsync();

    Assert.areEqual(JSON.stringify([ChatEngineTests.keysAsk.payload, ChatEngineTests.keysAsk.payload]),
      JSON.stringify([...reloaded, ...second].map(t => t.payload)));
    Assert.areEqual(JSON.stringify(ChatEngineTests.keysAsk.payload),
      JSON.stringify(Approval.fromJson(host.listener.events.find(t => t.name === EventName.ApprovalCreated)?.payload).payload));
    await host.engine.decideAsync(new ApprovalDecideParams(approval.id, "accept"));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async keepsTheKeysOfAWaitingRequestUntilTheNextRuntimeEndsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await using restarted = await TestDatabase.openAsync(host.directory.path);
    const approval = await ChatEngineTests.keysAskedAsync(host, chat.id);
    const approvals = new ApprovalsService(restarted);

    const before = await approvals.findAsync(approval.id);
    await host.engine.reconcileAsync();
    const after = await approvals.findAsync(approval.id);

    Assert.areEqual(JSON.stringify([ApprovalStatus.Pending, ChatEngineTests.keysAsk.payload]), JSON.stringify([before?.status, before?.payload]));
    Assert.areEqual(JSON.stringify([ApprovalStatus.Cancelled, ChatEngineTests.keysAsk.hidden?.payload, null]),
      JSON.stringify([after?.status, after?.payload, after?.hidden]));
    Assert.isTrue(JSON.stringify(before?.options).includes("hunter2"));
    Assert.areEqual("Allow once,Deny", after?.options.map(t => t.label).join());
    await host.engine.cancelAsync(new MessageIdParams(approval.messageId));
    await host.engine.waitForIdle();
  }

  @TestMethod
  @TestData("accept")
  @TestData("decline")
  @TestData(null)
  public async leavesNoTypedKeysInTheDatabaseFileOnceTheRequestEndedAndTheLogWasWrittenBack(decision: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const approval = await ChatEngineTests.keysAskedAsync(host, chat.id);
    await ChatEngineTests.writeBackAsync(host);
    const waiting = ChatEngineTests.databaseBytes(host);

    await (Object.isNull(decision) ? host.engine.cancelAsync(new MessageIdParams(approval.messageId))
      : host.engine.decideAsync(new ApprovalDecideParams(approval.id, decision)));
    await host.engine.waitForIdle();
    await ChatEngineTests.writeBackAsync(host);

    Assert.isTrue(waiting.includes("hunter2"));
    Assert.isFalse(ChatEngineTests.databaseBytes(host).includes("hunter2"));
    Assert.areNotEqual(ApprovalStatus.Pending, (await host.approvals.findAsync(approval.id))?.status);
  }

  @TestMethod
  public async refusesToDeleteTheChatOrTheTeammateWhileItsReplyWaitsWithTypedKeys(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    host.adapter.approvalAsk = ChatEngineTests.keysAsk;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana type it", null, null, [], [ana.id]));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const approval = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);

    const refusedChat = await Assert.throwsAsync(() => host.chats.deleteAsync(new ChatIdParams(chat.id)), ServiceException);
    const refusedTeammate = await Assert.throwsAsync(() => host.teammates.deleteAsync(new TeammateIdParams(ana.id)), ServiceException);
    const waiting = await host.approvals.findAsync(approval.id);
    await host.engine.cancelAsync(new MessageIdParams(approval.messageId));
    await host.engine.waitForIdle();

    Assert.areEqual([ErrorCode.Conflict, ErrorCode.Conflict].join(), [refusedChat.info.name, refusedTeammate.info.name].join());
    Assert.areEqual(ApprovalStatus.Pending, waiting?.status);
    Assert.isFalse(JSON.stringify((await host.approvals.findAsync(approval.id))?.toJson()).includes("hunter2"));
  }

  @TestMethod
  public async leavesNoTypedKeysInTheDatabaseFileOnceTheChatOfALateRequestIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const late = await ChatEngineTests.lateKeysAsync(host, chat.id, null);
    await ChatEngineTests.writeBackAsync(host);
    const waiting = ChatEngineTests.databaseBytes(host);

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.context.whenReclaimedAsync();
    await ChatEngineTests.writeBackAsync(host);

    Assert.isTrue(waiting.includes("hunter2"));
    Assert.isNull(await host.approvals.findAsync(late.id));
    Assert.isFalse(ChatEngineTests.databaseBytes(host).includes("hunter2"));
  }

  @TestMethod
  public async endsALateRequestWithoutItsTypedKeysAtTheNextStartAfterItsTeammateWasDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const late = await ChatEngineTests.lateKeysAsync(host, chat.id, ana);
    await ChatEngineTests.writeBackAsync(host);
    const waiting = ChatEngineTests.databaseBytes(host);

    await host.teammates.deleteAsync(new TeammateIdParams(ana.id));
    await host.engine.reconcileAsync();
    await ChatEngineTests.writeBackAsync(host);

    Assert.isTrue(waiting.includes("hunter2"));
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(late.id))?.status);
    Assert.isFalse(ChatEngineTests.databaseBytes(host).includes("hunter2"));
  }

  @TestMethod
  public async reconcilesRepliesAnEarlierRuntimeLeftOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.adapter.holdUntilAbort = true;
    host.adapter.approvalAsk = new ApprovalAsk("r1", ApprovalKind.Command, "exec", "run", null, [ChatEngineTests.accept]);
    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hold"));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chat.id))).length === 1, host.runs());
    const pendingApproval = Listed.at(await host.approvals.listAsync(new ChatIdParams(chat.id)), 0);
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);

    const interrupted = await engine.reconcileAsync();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));

    Assert.areEqual(1, interrupted.length);
    Assert.areEqual(MessageStatus.Interrupted, reply?.status);
    Assert.areEqual("The runtime stopped before this reply ended.", reply?.details[reply.details.length - 1]?.text);
    Assert.isFalse(Object.isNull(reply?.endedAt));
    Assert.isNotNull(reply);
    Assert.isNotNull(reply.startedAt);
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync(pendingApproval.id))?.status);
    Assert.isNull(await host.messages.findOpenReplyAsync(chat.id));
    Assert.areEqual(0, (await engine.reconcileAsync()).length);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(result)));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async showsAReplyAnEarlierRuntimeNeverStartedAsNotSentAndStartsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("sent", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    await host.messages.insertAsync(new Message("unsent", chat.id, 1, MessageAuthor.Provider, "sent", MessageStatus.Pending, [], provenance, "t", null, null));

    await host.engine.reconcileAsync();
    await host.engine.waitForIdle();
    const reply = await ChatEngineTests.messageAsync(host, "unsent");

    Assert.areEqual(MessageStatus.Interrupted, reply.status);
    Assert.areEqual("TeamRun stopped before this message was sent, so nobody got it. Send it again if you still want an answer.", reply.details.at(-1)?.text);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  public async saysThatItIsNotKnownWhoGotAMessageWhoseOtherReplyHadStarted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const reply = (id: string, sequence: number, trigger: string | null, isStarted: boolean): Message => new Message(id, chat.id, sequence, MessageAuthor.Provider,
      trigger, isStarted ? MessageStatus.Running : MessageStatus.Pending, [], provenance, "t", isStarted ? "t" : null, null);
    await host.messages.insertAsync(new Message("sent", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    for (const message of [reply("first", 1, "sent", true), reply("second", 2, "sent", false), reply("handed", 3, "first", false), reply("loose", 4, null, false)])
      await host.messages.insertAsync(message);

    await host.engine.reconcileAsync();
    const notes: (string | null | undefined)[] = [];
    for (const id of ["first", "second", "handed", "loose"])
      notes.push((await ChatEngineTests.messageAsync(host, id)).details.at(-1)?.text);

    Assert.areEqual(JSON.stringify([Resources.replyInterruptedByStop, Resources.replyMaybeNotSent, Resources.replyMaybeNotSent, Resources.replyMaybeNotSent]),
      JSON.stringify(notes));
  }

  @TestMethod
  public async stopsEverySubAgentAnEarlierRuntimeLeftRunningInAnyReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const agent = (sequence: number, status: SubAgentStatus, parent: number | null = null): MessageDetail => new MessageDetail(sequence, DetailKind.SubAgent,
      "Explore", new SubAgent(`t${sequence}`, null, "Explore", null, status, true).toJson(), "t", parent);
    const ended = new Message("ended", chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Running, [agent(0, SubAgentStatus.Running),
      agent(1, SubAgentStatus.Running, 0), agent(2, SubAgentStatus.Completed), new MessageDetail(3, DetailKind.SubAgent, "Broken", { status: "Running" }, "t")],
    provenance, "t", "t", null).withStatus(MessageStatus.Completed, "t2");
    const open = new Message("open", chat.id, 2, MessageAuthor.Provider, null, MessageStatus.Running, [agent(0, SubAgentStatus.Running)], provenance, "t", "t", null);
    await host.messages.insertAsync(ended);
    await host.messages.insertAsync(open);
    const late = new Approval("late", "ended", ApprovalKind.Command, "command", "Run", null, [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved,
      ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null);
    await host.approvals.insertAsync(late);
    const statuses = async (id: string): Promise<string> => (await ChatEngineTests.messageAsync(host, id)).details
      .map(t => t.kind === DetailKind.SubAgent && t.text === "Explore"
        ? SubAgent.fromJson(t.payload).status : t.text).join();

    const interrupted = await host.engine.reconcileAsync();

    Assert.areEqual("open", interrupted.map(t => t.id).join());
    Assert.areEqual("Stopped,Stopped,Completed,Broken", await statuses("ended"));
    Assert.areEqual("Stopped,The runtime stopped before this reply ended.", await statuses("open"));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync("ended"))?.status);
    Assert.areEqual("open:0,open,ended:0,ended:1,ended", host.listener.events.filter(t => t.name === EventName.DetailUpdated || t.name === EventName.MessageUpdated)
      .map(t => t.name === EventName.MessageUpdated ? Message.fromJson(t.payload).id : `${DetailEventPayload.fromJson(t.payload).messageId}:${DetailEventPayload.fromJson(t.payload).detail.sequence}`).join());
    Assert.areEqual("Broken", (await host.messages.listWithRunningSubAgentsAsync()).map(t => t.details[3]?.text).join());
    Assert.areEqual(ApprovalStatus.Cancelled, (await host.approvals.findAsync("late"))?.status);
    Assert.isTrue(host.listener.events.some(t => t.name === EventName.ApprovalUpdated && Approval.fromJson(t.payload).id === "late"));
  }

  @TestMethod
  public async reportsFilesChangedInTheWorkingTreeBesidesTheProvidersOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", "gone.txt": "remove me\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const reportedPath = join(folder, "reported.txt");
    host.adapter.writeFiles = { "base.txt": "changed\n", "reported.txt": "by the provider\n", "nested/added.txt": "new\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.FileChange, "Edit: reported.txt", { files: [reportedPath], changes: [] }, null)];
    host.adapter.afterDetails = () => rmSync(join(folder, "gone.txt"));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change things"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));
    const tree = reply?.details.find(t => t.text.startsWith("Shared working-tree changes"));
    const payload = TreeChanges.of(tree);

    Assert.areEqual(MessageStatus.Completed, reply?.status);
    Assert.areEqual("Shared working-tree changes (may include other chats or tools): base.txt, gone.txt, nested\\added.txt", tree?.text.replaceAll("/", "\\"));
    Assert.areEqual("workingTree", payload.source);
    Assert.areEqual("add,delete,update", payload.changes.map(t => t.kind).sort().join(","));
    Assert.isTrue(payload.changes.every(t => !Object.isNull(t.diff)));
    Assert.isTrue(payload.files.every(t => t.startsWith(folder)));
    Assert.areEqual("--- a/base.txt\n+++ b/base.txt\n@@ -1,1 +1,1 @@\n-one\n+changed\n", payload.changes.find(t => t.kind === "update")?.diff);
  }

  @TestMethod
  public async leavesARepositoryClonedDuringTheReplyOutOfEditedFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const source = new GitRepository(join(host.directory.path, "source"));
    source.write("README.md", "cloned\n");
    source.write("assets/icon.png", Buffer.from([0, 1, 2]));
    ChatEngineTests.commitBeforeTurn(source);
    const repo = new GitRepository(join(host.directory.path, "repo"));
    const base = repo.write("base.txt", "one\n");
    repo.commit();
    const existing = new GitRepository(join(repo.path, "existing"));
    existing.commit();
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "existing/add.txt": "more\n", "base.txt": "two\n", "lib/own.txt": "ours\n" };
    host.adapter.steps = [() => repo.git("clone", "-q", source.path, "lib/vendor")];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Clone and edit"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.text.startsWith("Shared working-tree changes")));

    Assert.isTrue(existsSync(join(repo.path, "lib", "vendor", "assets", "icon.png")));
    Assert.isFalse(host.checkpoints.reads.some(t => t.path.startsWith("lib/vendor/")));
    const expected = [base, join(repo.path, "lib", "own.txt"), join(existing.path, "add.txt")].sort().join();
    Assert.areEqual(expected, [...payload.files].sort().join());
    Assert.areEqual(expected, payload.changes.map(t => t.path).sort().join());
    Assert.isFalse(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async keepsFilesWrittenDuringGitInitAndUnderInvalidGitMarkersInEditedFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("plain");
    const chat = await host.createChatAsync(project);
    const files = ["app/main.ts", "empty/source.txt", "invalid/source.txt", "root.txt", "scaffold/index.js"];
    host.adapter.writeFiles = Object.fromEntries(files.map(t => [t, "new\n"]));
    host.adapter.steps = [(): void => {
      execFileSync("git", ["init", "-q", "app"], { cwd: project.rootPath, windowsHide: true });
      mkdirSync(join(project.rootPath, "empty", ".git"));
      writeFileSync(join(project.rootPath, "invalid", ".git"), "not a gitfile\n");
      new GitRepository(join(project.rootPath, "scaffold")).commit();
    }];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Create projects"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.text.startsWith("Shared working-tree changes")));

    Assert.areEqual(files.map(t => join(project.rootPath, t)).join(), payload.files.filter(t => !t.endsWith(".git")).sort().join());
  }

  @TestMethod
  public async readsNoDiffsForACloneWithASeparateGitDirectoryInAPlainFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const source = new GitRepository(join(host.directory.path, "source"));
    source.write("file.txt", "cloned\n");
    ChatEngineTests.commitBeforeTurn(source);
    const chat = await host.createChatAsync(await host.openProjectAsync("plain"));
    const clone = join(host.directory.path, "plain", "copy");
    host.adapter.steps = [
      new TurnDetail(DetailKind.Command, "git clone", { command: "git clone", status: "inProgress" }, "clone"),
      () => source.git("clone", "-q", "--separate-git-dir", join(host.directory.path, "metadata"), source.path, clone)
    ];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Clone"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];

    Assert.isTrue(existsSync(join(clone, "file.txt")));
    Assert.areEqual(0, host.checkpoints.reads.length);
    Assert.isFalse(details.some(t => t.kind === DetailKind.FileChange));
  }

  @TestMethod
  public async leavesThePathsGitIgnoresOutOfTheWorkingTreeChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", ".gitignore": "/_build/\n" });
    execFileSync("git", ["init", "-q"], { cwd: folder, windowsHide: true });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "changed\n", "_build/out.json": "{}\n", "_build/maps/out.js.map": "{}\n" };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change things"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.text.startsWith("Shared working-tree changes")));

    Assert.areEqual(`${join(folder, "base.txt")}|${join(folder, "base.txt")}`, `${payload.files.join()}|${payload.changes.map(t => t.path).join()}`);
    Assert.isFalse(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async notesThatFilesGitIgnoresMayBeListedWhenGitCantBeAskedInARepository(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", ".gitignore": "/_build/\n" });
    execFileSync("git", ["init", "-q"], { cwd: folder, windowsHide: true });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "changed\n", "_build/out.json": "{}\n" };
    const path = String(process.env["PATH"]);
    process.env["PATH"] = join(host.directory.path, "none");
    let details: readonly MessageDetail[];
    try {
      const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change things"));
      await host.engine.waitForIdle();
      details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];
    }
    finally {
      process.env["PATH"] = path;
    }

    Assert.areEqual(Resources.ignoresNotCheckedNote, details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.isTrue(details.some(t => t.kind === DetailKind.FileChange && t.text.includes("out.json")));
  }

  @TestMethod
  public async listsTheFileACommandEditedPastMoreIgnoredFilesThanTheChangesHoldThatComeFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "src/chat.ts": "one\n", ".gitignore": "/_build/\n" });
    execFileSync("git", ["init", "-q"], { cwd: folder, windowsHide: true });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const built = Array.from({ length: Resources.maximumEvidenceFiles + 1 }, (_, index) => [`_build/${index}.js`, "built\n"]);
    host.adapter.writeFiles = { ...Object.fromEntries(built), "src/chat.ts": "two\n" };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fix the chat"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(String(result.replies[0]?.id)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.text.startsWith("Shared working-tree changes")));

    Assert.areEqual(join(folder, "src", "chat.ts"), payload.files.join());
    Assert.isFalse(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async reportsChangesWithoutTheDiffsTheModuleCouldntReadOrCut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", "image.bin": "a\u0000b" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "changed\n", "image.bin": "c\u0000d", "large.txt": "x".repeat(Resources.maximumDiffBytes) };
    host.checkpoints.statuses.set("base.txt", ChangeStatus.Unknown);

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change things"));
    await host.engine.waitForIdle();
    const tree = (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details.find(t => t.text.startsWith("Shared working-tree changes"));
    const payload = TreeChanges.of(tree);

    Assert.areEqual("base.txt:update:null,image.bin:update:null,large.txt:add:null",
      payload.changes.map(t => `${t.path.split(/[\\/]/u).at(-1)}:${t.kind}:${t.diff}`).join(","));
    Assert.areEqual("image.bin,large.txt", host.checkpoints.reads.map(t => t.path).join(","));
    Assert.isTrue(host.checkpoints.reads.every(t => t.limit === Resources.maximumDiffBytes && Object.isNull(t.against?.checkpoint)));
  }

  @TestMethod
  public async listsTheFirstFilesOfALargeChangeAndNotesThatItLeftTheRestOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = Object.fromEntries(Array.from({ length: Resources.maximumEvidenceFiles + 1 },
      (_, index) => [`file-${String(index).padStart(5, "0")}.txt`, "x\n"]));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Install"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.kind === DetailKind.FileChange));

    Assert.areEqual(Resources.maximumEvidenceFiles, payload.changes.length);
    Assert.isTrue(payload.changes.every(t => !Object.isNull(t.diff)));
    Assert.areEqual(Resources.maximumEvidenceFiles, host.checkpoints.reads.length);
    Assert.areEqual(JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, partialEvidence: true }),
      JSON.stringify(details.find(t => t.text === Resources.incompleteWorkingTreeEvidence)?.payload));
  }

  @TestMethod
  public async leavesTheFilesTheProviderReportedOutBeforeTheEvidenceSpendsItsBounds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const reported = Array.from({ length: Resources.maximumEvidenceFiles }, (_, index) => `file-${String(index).padStart(5, "0")}.txt`);
    host.adapter.writeFiles = Object.fromEntries([...reported, "unreported.txt"].map(t => [t, "x\n"]));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.FileChange, "Edits", { files: reported.map(t => join(folder, t)), changes: [] }, null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Install"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details ?? [];
    const tree = TreeChanges.of(details.find(t => t.text.startsWith("Shared working-tree changes")));

    Assert.areEqual("unreported.txt", tree.changes.map(t => t.path.split(/[\\/]/u).at(-1)).join(","));
    Assert.areEqual("unreported.txt", host.checkpoints.reads.map(t => t.path).join(","));
    Assert.isFalse(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async notesOnceThatCommandsRanOutsideTheChatsFolderAndNamesAShortFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const outside = parse(folder).root;
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "printf", { command: "printf 'echo hi' > greet.sh", cwd: outside }, null),
      new TurnDetail(DetailKind.Command, "cat", { command: "cat greet.sh", cwd: outside }, null),
      new TurnDetail(DetailKind.Command, "ls", { command: "ls", cwd: join(folder, "src") }, null),
      new TurnDetail(DetailKind.Command, "pwd", { command: "pwd" }, null),
      new TurnDetail(DetailKind.Command, "true", null, null),
      new TurnDetail(DetailKind.Reasoning, "Thinking", { cwd: dirname(folder) }, null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
    await host.engine.waitForIdle();
    const notes = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details.filter(t => t.kind === DetailKind.Note) ?? [];

    Assert.areEqual(Resources.formatCommandsOutsideFolders(outside), notes.map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, folders: [outside] }), JSON.stringify(notes[0]?.payload));
  }

  @TestMethod
  public async namesTheChatsFolderWhenTheOutsideFoldersAreTooLongToName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const outside = join(host.directory.path, "o".repeat(Resources.maximumNamedFoldersLength));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "printf", { command: "printf hi > greet.sh", cwd: outside }, null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
    await host.engine.waitForIdle();
    const note = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details.find(t => t.kind === DetailKind.Note);

    Assert.areEqual(Resources.formatCommandsOutsideFolder(folder), note?.text);
  }

  @TestMethod
  public async comparesTheCommandsFoldersByTheirRealPathsAndNamesEachOutsideFolderOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "physical"), {});
    mkdirSync(join(folder, "src"));
    const alias = join(host.directory.path, "alias");
    symlinkSync(folder, alias, "junction");
    const other = join(host.directory.path, "other");
    mkdirSync(other);
    const otherAlias = join(host.directory.path, "other-alias");
    symlinkSync(other, otherAlias, "junction");
    const upper = join(host.directory.path, "PHYSICAL");
    const chat = await host.createChatAsync(await host.openProjectAsync("alias"));
    host.adapter.extraDetails = [folder, join(folder, "src"), "src", upper, "../other", other + sep, otherAlias]
      .map(t => new TurnDetail(DetailKind.Command, "ls", { command: "ls", cwd: t }, null));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "List"));
    await host.engine.waitForIdle();
    const notes = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details.filter(t => t.kind === DetailKind.Note) ?? [];
    const payload = JSON.stringify(notes.map(t => t.payload));

    Assert.areEqual(JSON.stringify([{ source: Resources.workingTreeSource, changesNote: true, folders: existsSync(upper) ? [other] : [upper, other] }]), payload);
  }

  @TestMethod
  public async notesThatTheFolderWasntComparedAfterAReplyWhoseCommandsRanWithoutACheckpointOrACompare(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "printf", { command: "printf hi > greet.sh", cwd: parse(host.directory.path).root }, null)];
    const setups = [
      (): void => { host.checkpoints.captureError = new Error("capture"); },
      (): void => { host.checkpoints.captureError = null; host.checkpoints.compareError = new Error("compare"); },
      (): void => { host.checkpoints.compareError = null; host.checkpoints.compareOutcome = CompareOutcome.CheckpointMissing; }];
    const notes: string[] = [];

    for (const setup of setups) {
      setup();
      const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
      await host.engine.waitForIdle();
      const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];
      notes.push(details.filter(t => t.kind === DetailKind.Note).map(t => `${t.text}:${JSON.stringify(t.payload)}`).join("|"));
    }

    const payload = JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, partialEvidence: true });
    const note = `${Resources.uncomparedWorkingTree}:${payload}`;
    const failed = JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, partialEvidence: true, checkpointReason: "Failed" });
    Assert.areEqual([`${Resources.formatCheckpointNotTakenNote(Resources.checkpointFailedReason)}:${failed}`, note, note].join(","), notes.join(","));
  }

  @TestMethod
  public async notesThatTheFolderWasntComparedAfterATurnThatFailedOnceItsCommandsRan(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "printf", { command: "printf hi > greet.sh" }, null)];
    host.adapter.afterDetails = (): void => {
      throw new Error("The provider exited.");
    };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);

    Assert.areEqual(MessageStatus.Failed, reply?.status);
    Assert.areEqual(Resources.uncomparedWorkingTree, reply?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async listsAFileACommandWroteInsideTheChatsFolderWithoutANote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "greet.sh": "echo hi\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "printf", { command: "printf 'echo hi' > greet.sh", cwd: folder, writes: ["greet.sh"],
      unnamedWrites: [] }, null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];

    Assert.areEqual(Resources.formatWorkingTreeChanges("greet.sh"), details.filter(t => t.kind === DetailKind.FileChange).map(t => t.text).join("|"));
    Assert.isFalse(details.some(t => t.kind === DetailKind.Note));
  }

  @TestMethod
  public async marksEachFileChangeWithTheChatsScratchFolderAndLeavesCommandsRunInItOutOfTheOutsideNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const scratch = host.context.chatScratch.pathOf(chat.id);
    const outside = parse(folder).root;
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "probe", { command: "node probe.js > out.log", cwd: join(scratch, "probes") }, null),
      new TurnDetail(DetailKind.Command, "scratch", { command: "node probe.js", cwd: scratch }, null),
      new TurnDetail(DetailKind.Command, "ls", { command: "ls", cwd: outside }, null),
      new TurnDetail(DetailKind.FileChange, "Write", { files: [join(scratch, "probe.js")], changes: [] }, null),
      new TurnDetail(DetailKind.FileChange, "Edits", ["a.txt"], null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Probe it"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];

    Assert.areEqual(Resources.formatCommandsOutsideFolders(outside), details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual(JSON.stringify([{ files: [join(scratch, "probe.js")], changes: [], scratchRoot: scratch }, ["a.txt"]]),
      JSON.stringify(details.filter(t => t.kind === DetailKind.FileChange).map(t => t.payload)));
  }

  @TestMethod
  public async marksTheFilesACommandSentItsOutputToInsideAndOutsideTheChatsFolderSoTheCardLeavesThemOutAndKeepsItsOtherChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "src.ts": "let a\n" });
    const outside = ChatEngineTests.folder(join(host.directory.path, "out"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const outsideLog = join(outside, "test.log");
    host.adapter.writeFiles = { "src.ts": "let a;\n", "logs/build.log": String.empty, "notes.txt": "x\n" };
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "prettier", { command: "npx prettier -w src.ts > logs/build.log 2>&1", cwd: folder,
        writes: ["src.ts", "logs/build.log"], unnamedWrites: ["."], outputWrites: ["logs/build.log"] }, null),
      new TurnDetail(DetailKind.Command, "test", { command: `npm test | tee ${outsideLog}`, cwd: folder, writes: [outsideLog], unnamedWrites: ["."],
        outputWrites: [outsideLog, 3] }, null),
      new TurnDetail(DetailKind.Command, "cat", { command: "cat < notes.txt", cwd: folder, writes: [], unnamedWrites: ["."] }, null)];
    host.adapter.afterDetails = (): void => writeFileSync(outsideLog, String.empty);

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Format and test"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);
    const names = (edits: readonly { readonly path: string }[]): string => edits.map(t => parse(t.path).base).sort().join("|");

    Assert.isNotNull(reply);
    if (Object.isNull(reply))
      return;
    Assert.areEqual("build.log|notes.txt|src.ts|test.log", names(new FileChangeReader().editsOf(reply)));
    Assert.areEqual("notes.txt|src.ts", names(new FileChangeReader().editedFilesOf(reply)));
  }

  @TestMethod
  public async listsTheFilesACommandNamedOutsideTheChatsFolderWithTheirDiffsAndNoNote(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const outside = ChatEngineTests.folder(join(host.directory.path, "out"), { "notes.txt": "one\ntwo\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const greet = join(outside, "greet.sh");
    const notes = join(outside, "notes.txt");
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "printf", { command: "/bin/bash -lc 'printf hi > greet.sh'", cwd: outside, writes: ["greet.sh"], unnamedWrites: [] },
        "c1"),
      new TurnDetail(DetailKind.Command, "echo", { tool: "Bash", input: { command: `echo three >> ${notes}` }, writes: [notes], unnamedWrites: [] }, "c2")];
    host.adapter.afterDetails = (): void => {
      writeFileSync(greet, "echo hi\n");
      writeFileSync(notes, "one\ntwo\nthree\n");
    };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write greet.sh"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];
    const listed = details.find(t => t.kind === DetailKind.FileChange);

    Assert.areEqual(Resources.formatCommandWrites(`${greet}, ${notes}`), listed?.text);
    Assert.areEqual(JSON.stringify({
      files: [greet, notes], status: Resources.completedStatus, changes: [
        { path: greet, kind: Resources.addKind, diff: `--- /dev/null\n+++ ${greet}\n@@ -0,0 +1,1 @@\n+echo hi` },
        { path: notes, kind: Resources.updateKind, diff: `--- ${notes}\n+++ ${notes}\n@@ -1,2 +1,3 @@\n one\n two\n+three` }
      ], source: Resources.workingTreeSource, scratchRoot: host.context.chatScratch.pathOf(chat.id)
    }), JSON.stringify(listed?.payload));
    Assert.isFalse(details.some(t => t.kind === DetailKind.Note));
  }

  @TestMethod
  public async keepsTheNoteForAnOutsideFolderWhereACommandRanWhatItCouldntName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const outside = ChatEngineTests.folder(join(host.directory.path, "out"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const note = outside.length <= Resources.maximumNamedFoldersLength ? Resources.formatCommandsOutsideFolders(outside)
      : Resources.formatCommandsOutsideFolder(folder);
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "python", { command: "/bin/bash -lc 'python gen.py'", cwd: outside, writes: [], unnamedWrites: ["."] }, null),
      new TurnDetail(DetailKind.Command, "cat", { command: "/bin/bash -lc 'cat gen.py'", cwd: join(host.directory.path, "elsewhere"), writes: [],
        unnamedWrites: [] }, null)];
    host.adapter.afterDetails = (): void => {
      writeFileSync(join(outside, "generated.txt"), "x\n");
    };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Generate"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];

    Assert.areEqual(note, details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.isFalse(details.some(t => t.kind === DetailKind.FileChange));
  }

  @TestMethod
  public async saysItLeftOutFilesWhenACommandNamedMoreOutsideTheChatsFolderThanItReads(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const outside = ChatEngineTests.folder(join(host.directory.path, "out"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const files = Array.from({ length: Resources.maximumEvidenceFiles + 1 }, (_, index) => join(outside, `f-${index}.txt`));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "touch", { command: "touch", writes: files, unnamedWrites: [] }, null)];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Touch them"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(result.replies[0]?.id ?? String.empty))?.details ?? [];

    Assert.areEqual(Resources.incompleteWorkingTreeEvidence, details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.isFalse(details.some(t => t.kind === DetailKind.FileChange));
  }

  @TestMethod
  public async listsTheFilesACommandNamedOutsideTheChatsFolderAfterATurnThatFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const outside = ChatEngineTests.folder(join(host.directory.path, "out"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const written = join(outside, "a.txt");
    const reported = join(outside, "b.txt");
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Command, "echo", { command: "echo", writes: [written, reported], unnamedWrites: [] }, null),
      new TurnDetail(DetailKind.FileChange, "Write", { files: [reported], changes: [] }, null)];
    host.adapter.afterDetails = (): void => {
      writeFileSync(written, "a\n");
      writeFileSync(reported, "b\n");
      throw new Error("The provider exited.");
    };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write a.txt"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(result.replies[0]?.id ?? String.empty);

    Assert.areEqual(MessageStatus.Failed, reply?.status);
    Assert.areEqual(`Write|${Resources.formatCommandWrites(written)}`, reply?.details.filter(t => t.kind === DetailKind.FileChange).map(t => t.text).join("|"));
    Assert.areEqual(Resources.uncomparedWorkingTree, reply?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
  }

  @TestMethod
  public async readsDiffsUpToItsByteBoundAndNotesTheFilesItLeftWithoutOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), {});
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const files = Math.ceil(Resources.maximumEvidenceDiffBytes / Resources.maximumDiffBytes) + 2;
    host.adapter.writeFiles = Object.fromEntries(Array.from({ length: files }, (_, index) => [`large-${index}.txt`, "x".repeat(Resources.maximumDiffBytes - 100)]));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Write large files"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details ?? [];
    const payload = TreeChanges.of(details.find(t => t.kind === DetailKind.FileChange));

    Assert.areEqual(files, payload.changes.length);
    Assert.areEqual(files - 1, host.checkpoints.reads.length);
    Assert.areEqual(`${"diff,".repeat(files - 2)}none,none`, payload.changes.map(t => Object.isNull(t.diff) ? "none" : "diff").join(","));
    Assert.areEqual(Resources.maximumEvidenceDiffBytes, host.checkpoints.readBytes);
    Assert.isTrue((host.checkpoints.reads.at(-1)?.limit ?? 0) < Resources.maximumDiffBytes);
    Assert.isTrue(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
  }

  @TestMethod
  public async keepsTheEvidenceCompleteWithinItsBoundsAndPassesTheRepliesSignalToTheModule(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "two\n", "new.txt": "x\n" };

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(ChatEngineTests.replyId(result)))?.details ?? [];

    Assert.isFalse(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
    const [capture, ...afterTurn] = host.checkpoints.signals;
    Assert.isTrue(capture instanceof AbortSignal && capture.aborted);
    Assert.areEqual(3, afterTurn.length);
    Assert.isTrue(afterTurn.every(t => t instanceof AbortSignal && t !== capture && t === afterTurn[0] && !t.aborted));
  }

  @TestMethod
  @TestData("capture", 0)
  @TestData("compare", 1)
  public async stopsAReplyBeforeItsTurnWhileTheModuleCapturesAndAfterItWhileItCompares(held: "capture" | "compare", turns: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.checkpoints.holds = held;
    host.adapter.writeFiles = { "base.txt": "two\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.until(`the held ${held}`, () => (held === "capture" ? host.checkpoints.captures : host.checkpoints.compares).length === 1, host.runs());

    const stopped = await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(sent)));

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.isTrue(host.checkpoints.signals.at(-1)?.aborted ?? false);
    Assert.areEqual(turns, host.adapter.requests.length);
    Assert.areEqual(turns === 1, !Object.isNullOrUndefined(stopped.provenance?.nativeTurnId));
    Assert.isUndefined(stopped.details.find(t => t.kind === DetailKind.FileChange));
    Assert.areEqual(turns === 1, stopped.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
    Assert.isFalse(host.log.lines.some(t => t.startsWith("The checkpoints module")));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async listsWhatAReplyStoppedDuringItsTurnChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.holdUntilAbort = true;
    host.adapter.writeFiles = { "base.txt": "two\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.until("the written file", () => readFileSync(join(folder, "base.txt"), "utf8") === "two\n", host.runs());

    const stopped = await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(sent)));

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.areEqual("Shared working-tree changes (may include other chats or tools): base.txt",
      stopped.details.find(t => t.kind === DetailKind.FileChange)?.text);
    Assert.isFalse(stopped.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
    Assert.isFalse(host.checkpoints.signals.at(-1)?.aborted ?? true);
  }

  @TestMethod
  @TestData("stop")
  @TestData("quit")
  public async notesAStoppedRepliesChangesAsIncompleteWhenAnotherStopOrQuittingEndsTheirCompare(ending: "stop" | "quit"): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.holdUntilAbort = true;
    host.adapter.writeFiles = { "base.txt": "two\n" };
    host.checkpoints.holds = "compare";
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    const id = ChatEngineTests.replyId(sent);
    await host.until("the written file", () => readFileSync(join(folder, "base.txt"), "utf8") === "two\n", host.runs());
    const first = host.engine.cancelAsync(new MessageIdParams(id));
    await host.until("the held compare", () => host.checkpoints.compares.length === 1, host.runs());

    await (ending === "stop" ? host.engine.cancelAsync(new MessageIdParams(id)) : host.engine.shutdown());
    const stopped = await first;

    Assert.areEqual(MessageStatus.Cancelled, stopped.status);
    Assert.isTrue(host.checkpoints.signals.at(-1)?.aborted ?? false);
    Assert.isUndefined(stopped.details.find(t => t.kind === DetailKind.FileChange));
    Assert.isTrue(stopped.details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async showsTheNoteThatNoCheckpointWasTakenOncePerChatUntilItsReasonChanges(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    const replies = [
      await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.TooLarge),
      await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.TooLarge),
      await ChatEngineTests.sendRefusedAsync(host, other.id, CaptureOutcome.TooLarge),
      await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.TooLarge),
      await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.LowDiskSpace),
      await ChatEngineTests.sendRefusedAsync(host, chat.id, null),
      await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.LowDiskSpace)
    ];
    const failure = new Error("read");
    host.messages.findEarlierCheckpointRefusalAsync = () => Promise.reject(failure);
    const unread = await ChatEngineTests.sendRefusedAsync(host, chat.id, CaptureOutcome.LowDiskSpace);

    Assert.areEqual([ChatEngineTests.checkpointNote("TooLarge", false), ChatEngineTests.checkpointNote("TooLarge", true),
      ChatEngineTests.checkpointNote("TooLarge", false), ChatEngineTests.checkpointNote("TooLarge", true),
      ChatEngineTests.checkpointNote("LowDiskSpace", false), "null", ChatEngineTests.checkpointNote("LowDiskSpace", false),
      ChatEngineTests.checkpointNote("LowDiskSpace", false)].join("\n"), [...replies, unread].map(t => ChatEngineTests.checkpointNoteOf(t)).join("\n"));
    Assert.isTrue(host.log.lines.includes(Resources.formatEarlierCheckpointNotRead(unread?.id ?? String.empty, Resources.formatFailureKind(failure))));
  }

  @TestMethod
  public async logsACheckpointTheModuleDidntTakeAndChangesItDidntCompareByTheirOutcomes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.checkpoints.captureOutcome = CaptureOutcome.HeldUp;
    const before = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Before"));
    await host.engine.waitForIdle();
    host.checkpoints.captureOutcome = null;
    host.checkpoints.compareOutcome = CompareOutcome.CheckpointMissing;
    host.adapter.writeFiles = { "base.txt": "two\n" };
    const after = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "After"));
    await host.engine.waitForIdle();

    Assert.isNull(await host.messages.findCheckpointAsync(ChatEngineTests.replyId(before)));
    Assert.isTrue(host.log.lines.includes(Resources.formatCheckpointNotTaken(ChatEngineTests.replyId(before), CaptureOutcome.HeldUp.value)));
    Assert.isTrue(host.log.lines.includes(Resources.formatChangesNotCompared(ChatEngineTests.replyId(after), CompareOutcome.CheckpointMissing.value)));
    Assert.isUndefined((await host.messages.findAsync(ChatEngineTests.replyId(after)))?.details.find(t => t.kind === DetailKind.FileChange));
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(ChatEngineTests.replyId(after)))?.status);
  }

  @TestMethod
  public async logsHowManyChangedFilesTheModuleFoundAndWhereItFoundThemAndNothingForAReplyThatChangedNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.checkpoints.compareMethod = CompareMethod.Watch;
    host.adapter.writeFiles = { "base.txt": "two\n", "reported.txt": "new\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.FileChange, "Provider edits", { files: [join(folder, "reported.txt")], changes: [] }, null)];
    const watched = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Watched"));
    await host.engine.waitForIdle();
    host.checkpoints.compareMethod = CompareMethod.Walk;
    host.adapter.extraDetails = [];
    host.adapter.writeFiles = { "base.txt": "three\n" };
    const walked = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Walked"));
    await host.engine.waitForIdle();
    host.adapter.writeFiles = {};
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Nothing"));
    await host.engine.waitForIdle();

    Assert.areEqual([Resources.formatChangesFound(ChatEngineTests.replyId(watched), 2, true),
      Resources.formatChangesFound(ChatEngineTests.replyId(walked), 1, false)].join("\n"),
      host.log.lines.filter(t => t.startsWith("The checkpoints module found")).join("\n"));
  }

  @TestMethod
  public async recognizesProviderPathsThroughADirectoryAliasIncludingDeletedFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "physical"), { "base.txt": "before\n", "gone.txt": "remove me\n" });
    const alias = join(host.directory.path, "alias");
    symlinkSync(folder, alias, "junction");
    const chat = await host.createChatAsync(await host.openProjectAsync("alias"));
    host.adapter.writeFiles = { "base.txt": "changed\n", "reported.txt": "reported\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.FileChange, "Provider edits", {
      files: [join(alias, "reported.txt"), join(alias, "gone.txt"), join(alias, "absent", "unknown.txt")], changes: []
    }, null)];
    host.adapter.afterDetails = () => rmSync(join(folder, "gone.txt"));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change through an alias"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));
    Assert.areEqual(MessageStatus.Completed, reply?.status);
    const tree = reply?.details.find(t => t.text.startsWith("Shared working-tree changes"));
    Assert.areEqual("Shared working-tree changes (may include other chats or tools): base.txt", tree?.text);
  }

  @TestMethod
  public async staysQuietWhenTheWorkingTreeDidNotChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Nothing"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));

    Assert.isUndefined(reply?.details.find(t => t.kind === DetailKind.FileChange));
  }

  @TestMethod
  public async storesGeneratedImagesAsFiles(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.Note, "Generated image", { itemType: "imageGeneration", imageData: png, mediaType: "image/png", savedPath: null }, null),
      new TurnDetail(DetailKind.Note, "Unknown media", { imageData: png, mediaType: "image/tiff" }, null),
      new TurnDetail(DetailKind.Note, "No data", { imageData: null, mediaType: "image/png" }, null),
      new TurnDetail(DetailKind.Note, "Plain", "text", null)
    ];

    const result = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Draw"));
    await host.engine.waitForIdle();
    const reply = await host.messages.findAsync(ChatEngineTests.replyId(result));
    const stored = ImagePayload.of(reply?.details[0]);
    Assert.isNotNull(stored.storedPath);

    Assert.isNull(stored.imageData);
    Assert.areEqual(join(host.directory.path, "images", `${ChatEngineTests.replyId(result)}-0.png`).toLowerCase(), stored.storedPath.toLowerCase());
    Assert.areEqual(png, readFileSync(stored.storedPath).toString("base64"));
    Assert.areEqual(png, ImagePayload.of(reply?.details[1]).imageData);
    Assert.isNull(ImagePayload.of(reply?.details[2]).imageData);
    Assert.areEqual("text", reply?.details[3]?.payload);
  }

  @TestMethod
  public async rewindsAChatRestoringTheFilesAndStartingAFreshSession(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "changed\n", "new.txt": "x\n" };
    const first = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.adapter.writeFiles = { "base.txt": "changed again\n" };
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    const checkpoint = await host.messages.findCheckpointAsync(ChatEngineTests.replyId(second));

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, true));
    const left = await ChatEngineTests.memberAsync(host, chat.id);
    host.adapter.writeFiles = {};
    const third = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Third"));
    await host.engine.waitForIdle();

    Assert.areEqual(`${second.sent.id},${ChatEngineTests.replyId(second)}`, result.removedMessageIds.join(","));
    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([left.nativeSessionId, left.forkedSession]));
    Assert.areEqual(1, result.restoredFiles);
    Assert.isNull(result.restoreRefusal);
    Assert.areEqual("changed\n", readFileSync(join(folder, "base.txt"), "utf8"));
    Assert.areEqual("x\n", readFileSync(join(folder, "new.txt"), "utf8"));
    Assert.areEqual(checkpoint, host.checkpoints.previews[0]?.checkpoint);
    Assert.isFalse(Object.isNull(await host.messages.findCheckpointAsync(ChatEngineTests.replyId(first))));
    Assert.areNotEqual(checkpoint, await host.messages.findCheckpointAsync(ChatEngineTests.replyId(first)));
    Assert.areEqual(checkpoint, host.checkpoints.restores[0]?.plan.checkpoint);
    Assert.isFalse(existsSync(join(folder, ".git")));
    Assert.areEqual(1, host.listener.count(EventName.ChatRewound));
    Assert.areEqual(2, ChatRewoundPayload.fromJson(host.listener.events.find(t => t.name === EventName.ChatRewound)?.payload).fromSequence);
    Assert.isNull(host.adapter.requests[2]?.resumeNativeSessionId);
    Assert.areEqual("You are @Helper, a teammate in this TeamRun chat. What was said before:\n\nUser: First\n\n@Helper: Working\n\nUser: Third",
      host.adapter.requests[2]?.prompt);
    Assert.areEqual("Third", third.sent.details[0]?.text);
    const kept = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User);
    Assert.areEqual("First,Third", kept.map(t => t.details[0]?.text).join(","));
  }

  @TestMethod
  public async rewindsOnlyThePathsTheRemovedRepliesChangedLeavingEveryOtherChangeAsItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", "other.txt": "o\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "changed\n" };
    host.adapter.extraDetails = [new TurnDetail(DetailKind.FileChange, "Edits", {
      files: [join(folder, "reported.txt"), "relative.txt", folder, dirname(folder), join(dirname(folder), "elsewhere.txt"), "a\\b.txt"], changes: []
    }, null)];
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Edit"));
    await host.engine.waitForIdle();
    writeFileSync(join(folder, "other.txt"), "outside\n");
    writeFileSync(join(folder, "late.txt"), "late\n");

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, sent.sent.id, true));
    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.isNull(scope.wholeFolderReason);
    Assert.areEqual(JSON.stringify(["base.txt", "relative.txt", "reported.txt", ...sep === "/" ? [] : ["a/b.txt"]].sort()),
      JSON.stringify([...host.checkpoints.previews[0]?.paths ?? []].sort()));
    Assert.areEqual(1, result.restoredFiles);
    Assert.areEqual("one\n", readFileSync(join(folder, "base.txt"), "utf8"));
    Assert.areEqual("outside\n", readFileSync(join(folder, "other.txt"), "utf8"));
    Assert.isTrue(existsSync(join(folder, "late.txt")));
  }

  @TestMethod
  public async rewindsTheWholeFolderPastAReplyWhoseComparisonFailedOrWasRefused(): Promise<void> {
    const setups = [
      (host: CoreHost): void => { host.checkpoints.compareError = new Error("compare"); },
      (host: CoreHost): void => { host.checkpoints.compareOutcome = CompareOutcome.CheckpointMissing; }];
    const results: string[] = [];

    for (const setup of setups) {
      await using host = await CoreHost.createAsync();
      const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
      const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
      setup(host);
      host.adapter.afterDetails = (): void => writeFileSync(join(folder, "base.txt"), "changed\n");
      const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Edit"));
      await host.engine.waitForIdle();
      const notes = (await host.messages.findAsync(sent.replies[0]?.id ?? String.empty))?.details.filter(t => t.kind === DetailKind.Note) ?? [];
      const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, sent.sent.id, true));
      const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));
      results.push([...notes.map(t => `${t.text}:${JSON.stringify(t.payload)}`), scope.wholeFolderReason, JSON.stringify(host.checkpoints.previews[0]?.paths),
        result.restoredFiles, readFileSync(join(folder, "base.txt"), "utf8")].join("|"));
    }

    const note = `${Resources.incompleteWorkingTreeEvidence}:${JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, partialEvidence: true })}`;
    const reason = Resources.wholeFolderReason;
    Assert.areEqual([`${note}|${reason}|null|1|one\n`, `${note}|${reason}|null|1|one\n`].join(","), results.join(","));
  }

  @TestMethod
  public async rewindsTheWholeFolderPastAReplyWhoseEvidenceLeftFilesOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.afterDetails = (): void => {
      for (let index = 0; index <= Resources.maximumEvidenceFiles; index++)
        writeFileSync(join(folder, `file-${String(index).padStart(5, "0")}.txt`), "x\n");
    };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Install"));
    await host.engine.waitForIdle();
    const details = (await host.messages.findAsync(sent.replies[0]?.id ?? String.empty))?.details ?? [];

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, sent.sent.id, true));
    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.areEqual(Resources.wholeFolderReason, scope.wholeFolderReason);
    Assert.isTrue(details.some(t => t.text === Resources.incompleteWorkingTreeEvidence));
    Assert.areEqual("null", JSON.stringify(host.checkpoints.previews[0]?.paths));
    Assert.areEqual(Resources.maximumEvidenceFiles + 1, result.restoredFiles);
    Assert.areEqual("base.txt", readdirSync(folder).join());
  }

  @TestMethod
  public async rewindsTheWholeFolderPastALaterRemovedReplyThatTookNoCheckpoint(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "first\n" };
    const first = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.checkpoints.captureError = new Error("capture");
    host.adapter.writeFiles = {};
    host.adapter.afterDetails = (): void => writeFileSync(join(folder, "late.txt"), "late\n");
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    const secondReply = await host.messages.findAsync(second.replies[0]?.id ?? String.empty);
    const secondCheckpoint = await host.messages.findCheckpointAsync(second.replies[0]?.id ?? String.empty);

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, true));
    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

    Assert.areEqual(Resources.wholeFolderReason, scope.wholeFolderReason);
    Assert.isNull(secondCheckpoint);
    Assert.areEqual(MessageStatus.Completed, secondReply?.status);
    Assert.areEqual(Resources.formatCheckpointNotTakenNote(Resources.checkpointFailedReason), secondReply?.details.filter(t => t.kind === DetailKind.Note).map(t => t.text).join("|"));
    Assert.areEqual("null", JSON.stringify(host.checkpoints.previews[0]?.paths));
    Assert.areEqual(2, result.restoredFiles);
    Assert.areEqual("base.txt:one\n", readdirSync(folder).map(t => `${t}:${readFileSync(join(folder, t), "utf8")}`).join());
  }

  @TestMethod
  public async rewindsNothingPastAReplyThatReportedNoPaths(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Note, "Read the files", null, null)];
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Look"));
    await host.engine.waitForIdle();
    writeFileSync(join(folder, "base.txt"), "later\n");

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.areEqual("[]", JSON.stringify(host.checkpoints.previews[0]?.paths));
    Assert.areEqual(0, result.restoredFiles);
    Assert.areEqual("later\n", readFileSync(join(folder, "base.txt"), "utf8"));
  }

  @TestMethod
  public async rewindsAFileACommandRenamedAndOneItDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "old.txt": "old\n", "gone.txt": "gone\n", "kept.txt": "kept\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.extraDetails = [new TurnDetail(DetailKind.Command, "mv", { command: "mv old.txt new.txt && rm gone.txt", cwd: folder }, null)];
    host.adapter.afterDetails = (): void => {
      renameSync(join(folder, "old.txt"), join(folder, "new.txt"));
      rmSync(join(folder, "gone.txt"));
    };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Tidy"));
    await host.engine.waitForIdle();
    writeFileSync(join(folder, "kept.txt"), "later\n");

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.areEqual(JSON.stringify(["gone.txt", "new.txt", "old.txt"]), JSON.stringify([...host.checkpoints.previews[0]?.paths ?? []].sort()));
    Assert.areEqual(3, result.restoredFiles);
    Assert.areEqual("gone.txt:gone\n,kept.txt:later\n,old.txt:old\n",
      readdirSync(folder).sort().map(t => `${t}:${readFileSync(join(folder, t), "utf8")}`).join());
  }

  @TestMethod
  public async rewindsAFileTwoRemovedRepliesChangedToTheFirstRepliesCheckpoint(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n", "other.txt": "o\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const sent: MessageSendResult[] = [];
    for (let i = 0; i < 2; i++) {
      host.adapter.writeFiles = { "base.txt": `reply ${i}\n` };
      sent.push(await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, `Message ${i}`)));
      await host.engine.waitForIdle();
    }
    writeFileSync(join(folder, "other.txt"), "later\n");

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent[0]?.sent.id ?? String.empty, true));

    Assert.areEqual(JSON.stringify(["base.txt"]), JSON.stringify(host.checkpoints.previews[0]?.paths));
    Assert.areEqual(1, result.restoredFiles);
    Assert.areEqual("one\n|later\n", ["base.txt", "other.txt"].map(t => readFileSync(join(folder, t), "utf8")).join("|"));
  }

  @TestMethod
  public async rewindsTheFilesASubAgentOfARemovedReplyChanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.extraDetails = [
      new TurnDetail(DetailKind.SubAgent, "Explore", new SubAgent("t1", "Explore", "Explore", null, SubAgentStatus.Completed, true).toJson(), "agent"),
      new TurnDetail(DetailKind.FileChange, "Edit", { files: [join(folder, "agent.txt")], changes: [] }, "edit", "agent")];
    host.adapter.afterDetails = (): void => writeFileSync(join(folder, "agent.txt"), "agent\n");
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Delegate"));
    await host.engine.waitForIdle();
    writeFileSync(join(folder, "base.txt"), "later\n");

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.areEqual(JSON.stringify(["agent.txt"]), JSON.stringify(host.checkpoints.previews[0]?.paths));
    Assert.areEqual(1, result.restoredFiles);
    Assert.isFalse(existsSync(join(folder, "agent.txt")));
    Assert.areEqual("later\n", readFileSync(join(folder, "base.txt"), "utf8"));
  }

  @TestMethod
  public async rewindsReadingNoDetailsAndRestoringTheFirstRemovedRepliesCheckpointThroughOnePreview(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    const sent: MessageSendResult[] = [];
    for (let i = 0; i < 3; i++) {
      host.adapter.writeFiles = { "base.txt": `reply ${i}\n` };
      sent.push(await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, `Message ${i}`)));
      await host.engine.waitForIdle();
    }
    let detailedLists = 0;
    const list = host.messages.listAsync.bind(host.messages);
    host.messages.listAsync = (params, transaction) => {
      detailedLists++;
      return list(params, transaction);
    };
    const checkpoint = await host.messages.findCheckpointAsync(ChatEngineTests.replyId(Listed.at(sent, 0)));

    await host.engine.rewindAsync(new ChatRewindParams(chat.id, Listed.at(sent, 0).sent.id, true));

    Assert.areEqual(0, detailedLists);
    Assert.areEqual(1, host.checkpoints.previews.length);
    Assert.areEqual(1, host.checkpoints.restores.length);
    Assert.areEqual(checkpoint, host.checkpoints.previews[0]?.checkpoint);
    Assert.areEqual("one\n", readFileSync(join(folder, "base.txt"), "utf8"));
  }

  @TestMethod
  public async rewindsAndPublishesItWhenTheModuleRefusesTheRestore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "reply\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    host.checkpoints.restoreOutcome = RestoreOutcome.MovedOn;
    const invalidated = host.listener.count(EventName.StateInvalidated);

    const moved = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.areEqual(2, moved.removedMessageIds.length);
    Assert.isNull(moved.restoredFiles);
    Assert.areEqual(Resources.formatRestoreRefusal(RestoreOutcome.MovedOn.value), moved.restoreRefusal);
    Assert.areNotEqual(Resources.formatRestoreRefusal("unknown outcome"), moved.restoreRefusal);
    Assert.areEqual(1, host.listener.count(EventName.ChatRewound));
    Assert.areEqual(invalidated + 1, host.listener.count(EventName.StateInvalidated));
    Assert.areEqual("reply\n", readFileSync(join(folder, "base.txt"), "utf8"));
  }

  @TestMethod
  public async refusesARestoreWhoseCheckpointWouldBeTooLarge(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "reply\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    host.checkpoints.restoreOutcome = RestoreOutcome.TooLarge;

    const refused = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    Assert.isNull(refused.restoredFiles);
    Assert.areEqual("The checkpoint taken before a restore would have held over 1 GiB of new and changed files, so no files were restored.",
      refused.restoreRefusal);
    Assert.areEqual("reply\n", readFileSync(join(folder, "base.txt"), "utf8"));
  }

  @TestMethod
  public async rewindsNothingWhenThePreviewOrTheRestoreThrows(): Promise<void> {
    for (const failing of ["preview", "restore"]) {
      await using host = await CoreHost.createAsync();
      const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
      const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
      host.adapter.writeFiles = { "base.txt": "reply\n" };
      const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
      await host.engine.waitForIdle();
      const failure = new Error(`The ${failing} failed.`);
      host.checkpoints.previewError = failing === "preview" ? failure : null;
      host.checkpoints.restoreError = failing === "restore" ? failure : null;

      const thrown = await Assert.throwsAsync(() => host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true)), Error);

      Assert.areEqual(failure, thrown);
      Assert.areEqual(2, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
      Assert.areEqual(0, host.listener.count(EventName.ChatRewound));
      Assert.areEqual("reply\n", readFileSync(join(folder, "base.txt"), "utf8"));
    }
  }

  @TestMethod
  @TestData("error")
  @TestData("text")
  public async saysTheFilesWereRestoredAndWhyWhenARewindCantRemoveItsMessagesAndRemovesThemOnASecondRewind(thrownAs: "error" | "text"): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "reply\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    const reason = thrownAs === "error" ? "The disk is full." : "database or disk is full";
    const failure: unknown = thrownAs === "error" ? new Error(reason) : reason;
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    let failures = 1;
    connection.runInTransactionAsync = async work => failures-- > 0
      ? await runInTransactionAsync(async transaction => {
        await work(transaction);
        throw failure;
      })
      : await runInTransactionAsync(work);

    const thrown = await Assert.throwsAsync(() => host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true)), ServiceException);
    const kept = (await host.messages.listAsync(new MessageListParams(chat.id, null))).length;
    const restored = readFileSync(join(folder, "base.txt"), "utf8");
    const again = await host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true));

    const described = RequestDispatcher.describe(thrown);
    Assert.areEqual(`${ErrorCode.Internal}:${Resources.formatRewindNotSavedAfterRestore(reason)}:true:true`,
      `${described.name}:${described.message}:${described.message.endsWith(`Rewind again to remove them. They couldn't be removed: ${reason}`)}:${thrown.cause === failure}`);
    Assert.areEqual("2:one\n", `${kept}:${restored}`);
    Assert.areEqual(2, again.removedMessageIds.length);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    Assert.areEqual(1, host.listener.count(EventName.ChatRewound));
  }

  @TestMethod
  public async saysTheFilesWereRestoredWhenARewindFailsAfterTheRestoreBeforeItsTransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "reply\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    const failure = new Error("The chat's history couldn't be read.");
    const listOutlines = host.messages.listOutlinesAsync.bind(host.messages);
    let reads = 0;
    host.messages.listOutlinesAsync = (chatId, afterSequence, transaction) =>
      ++reads === 2 ? Promise.reject(failure) : listOutlines(chatId, afterSequence, transaction);

    const thrown = await Assert.throwsAsync(() => host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, true)), ServiceException);

    const described = RequestDispatcher.describe(thrown);
    Assert.areEqual(`${ErrorCode.Internal}:${Resources.formatRewindNotSavedAfterRestore(failure.message)}:true`,
      `${described.name}:${described.message}:${thrown.cause === failure}`);
    Assert.areEqual("2:one\n", `${(await host.messages.listAsync(new MessageListParams(chat.id, null))).length}:${readFileSync(join(folder, "base.txt"), "utf8")}`);
  }

  @TestMethod
  public async failsARewindThatRestoresNoFilesWithItsOwnErrorWhenItsMessagesCantBeRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    host.adapter.writeFiles = { "base.txt": "reply\n" };
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Change"));
    await host.engine.waitForIdle();
    const failure = new Error("The disk is full.");
    const connection = host.context.database.connection;
    const runInTransactionAsync = connection.runInTransactionAsync.bind(connection);
    connection.runInTransactionAsync = async work => await runInTransactionAsync(async transaction => {
      await work(transaction);
      throw failure;
    });

    const thrown = await Assert.throwsAsync(() => host.engine.rewindAsync(new ChatRewindParams(chat.id, sent.sent.id, false)), Error);

    Assert.areEqual(failure, thrown);
    Assert.areEqual("2:reply\n", `${(await host.messages.listAsync(new MessageListParams(chat.id, null))).length}:${readFileSync(join(folder, "base.txt"), "utf8")}`);
  }

  @TestMethod
  public async failsAProjectChatsReplyWithoutStartingTheProviderWhileTheProjectsFolderIsMissingAndRunsItOnceTheFolderIsBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    rmSync(project.rootPath, { recursive: true });

    const missing = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Gone"));
    await host.engine.waitForIdle();
    const failed = await ChatEngineTests.replyOfAsync(host, missing);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Failed, failed.status);
    Assert.areEqual(`${DetailKind.Error} ${Resources.formatWorkFolderMissing(project.rootPath)}`, failed.details.map(t => `${t.kind} ${t.text}`).join());
    Assert.areEqual(MessageStatus.Failed, host.listener.events.filter(t => t.name === EventName.MessageUpdated).map(t => Message.fromJson(t.payload))
      .filter(t => t.id === failed.id).at(-1)?.status);
    Assert.areEqual(0, host.engine.activeRunCount);

    mkdirSync(project.rootPath);
    const back = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Back"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Still here"));
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Completed, (await ChatEngineTests.replyOfAsync(host, back)).status);
    Assert.areEqual(`${project.id} true,${project.id} false`, host.listener.events.filter(t => t.name === EventName.ProjectFolderChanged)
      .map(t => ProjectFolderChange.fromJson(t.payload)).map(t => `${t.projectId} ${t.folderMissing}`).join());
  }

  @TestMethod
  public async failsAProjectChatsReplyWhenTheProjectsFolderIsAFileNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    rmSync(project.rootPath, { recursive: true });
    writeFileSync(project.rootPath, "not a folder");

    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "File"));
    await host.engine.waitForIdle();

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(Resources.formatWorkFolderMissing(project.rootPath), (await ChatEngineTests.replyOfAsync(host, sent)).details.at(-1)?.text);
  }

  @TestMethod
  public async failsAProjectChatsReplyWithTheMissingNoteWhenItsFolderCantBeReadWhateverTheError(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    const notes: string[] = [];

    for (const code of ["EACCES", "ENOTDIR", "EBUSY"]) {
      host.folderStat.failNext(project.rootPath, code);
      const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, code));
      await host.engine.waitForIdle();
      notes.push((await ChatEngineTests.replyOfAsync(host, sent)).details.map(t => t.text).join());
    }

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual([1, 2, 3].map(() => Resources.formatWorkFolderMissing(project.rootPath)).join("|"), notes.join("|"));
  }

  @TestMethod
  public async leavesAReplyCancelledWhileItsFolderIsCheckedCancelledWithoutStartingItsProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("repo");
    const chat = await host.createChatAsync(project);
    host.folderStat.hold(project.rootPath);
    const before = host.folderStat.paths.length;

    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Cancel"));
    await host.until("the held folder check", () => host.folderStat.paths.length > before, host.runs());
    const cancelled = host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(sent)));
    host.folderStat.release(project.rootPath, false);
    await cancelled;
    await host.engine.waitForIdle();
    const reply = await ChatEngineTests.replyOfAsync(host, sent);

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, reply.status);
    Assert.areEqual(0, reply.details.length);
  }

  @TestMethod
  public async failsAProjectChatsReplyAsUnreachableWhenItsFolderCheckNeverAnswersWhileOtherChatsReplyMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("share");
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(await host.openProjectAsync("local"));
    host.folderStat.hold(project.rootPath);

    const held = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Held"));
    const free = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, other.id, "Free"));
    while ((await ChatEngineTests.replyOfAsync(host, free)).status !== MessageStatus.Completed)
      await host.listener.next(EventName.MessageUpdated);
    const waiting = (await ChatEngineTests.replyOfAsync(host, held)).status;
    host.timer.advance(1_000);
    await host.engine.waitForIdle();
    const failed = await ChatEngineTests.replyOfAsync(host, held);

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areNotEqual(MessageStatus.Failed, waiting);
    Assert.areEqual(MessageStatus.Failed, failed.status);
    Assert.areEqual(Resources.formatWorkFolderUnreachable(project.rootPath), failed.details.at(-1)?.text);
    Assert.areEqual(`${project.id} true`, host.listener.events.filter(t => t.name === EventName.ProjectFolderChanged)
      .map(t => ProjectFolderChange.fromJson(t.payload)).map(t => `${t.projectId} ${t.folderMissing}`).join());
  }

  @TestMethod
  public async checksAProjectsFolderOnceForEveryReplyOfASend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync("share");
    const chat = await host.createChatAsync(project);
    const provider = await host.providerOfAsync();
    const [ana, ben] = await Promise.all(["Ana", "Ben"].map(t => host.teammates.createAsync(new TeammateCreateParams(t, null, provider.id, Harness.Provider, null, null))));
    Assert.isDefined(ana);
    Assert.isDefined(ben);
    const before = host.folderStat.paths.length;
    host.folderStat.hold(project.rootPath);

    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana @Ben go", null, null, [], [ana.id, ben.id]));
    await host.until("the reply's folder check", () => host.folderStat.paths.length > before, host.runs());
    host.timer.advance(1_000);
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.folderStat.paths.length - before);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual([ana, ben].map(() => `${MessageStatus.Failed} ${Resources.formatWorkFolderUnreachable(project.rootPath)}`).join("|"),
      (await Promise.all(sent.replies.map(t => host.messages.findAsync(t.id)))).map(t => `${t?.status} ${t?.details.at(-1)?.text}`).join("|"));
  }

  @TestMethod
  public async runsAChatWithoutAProjectWhoseFolderIsGoneInItsFolderMadeAnew(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = host.context.chatFolders.prepare(chat.id);
    rmSync(folder, { recursive: true });

    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Again"));
    await host.engine.waitForIdle();

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Completed, (await ChatEngineTests.replyOfAsync(host, sent)).status);
    Assert.isTrue(existsSync(folder));
  }

  @TestMethod
  public async rewindsWithoutFilesWhenTheModuleHasNoPlanOrTheProjectsFolderIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const folder = ChatEngineTests.folder(join(host.directory.path, "repo"), { "base.txt": "one\n" });
    const chat = await host.createChatAsync(await host.openProjectAsync("repo"));
    for (const text of ["First", "Second"]) {
      host.adapter.writeFiles = { "base.txt": `${text}\n` };
      await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, text));
      await host.engine.waitForIdle();
    }
    const sent = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User);
    host.checkpoints.previewOutcome = PreviewOutcome.HeldUp;

    const held = await host.engine.rewindAsync(new ChatRewindParams(chat.id, Listed.at(sent, 1).id, true));
    host.checkpoints.previewOutcome = null;
    rmSync(folder, { recursive: true });
    const gone = await host.engine.rewindAsync(new ChatRewindParams(chat.id, Listed.at(sent, 0).id, true));

    Assert.isNull(held.restoredFiles);
    Assert.areEqual(Resources.formatRestoreRefusal(PreviewOutcome.HeldUp.value), held.restoreRefusal);
    Assert.areEqual(0, host.checkpoints.restores.length);
    Assert.isNull(gone.restoredFiles);
    Assert.areEqual(Resources.formatRestoreRefusal(PreviewOutcome.FolderMissing.value), gone.restoreRefusal);
    Assert.areEqual(2, gone.removedMessageIds.length);
    Assert.isFalse(existsSync(folder));
  }

  @TestMethod
  public async rewindsByForkingTheProvidersSessionWhenItCan(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const first = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Third"));
    await host.engine.waitForIdle();
    Assert.areEqual("turn-1", (await host.messages.findAsync(ChatEngineTests.replyId(first)))?.provenance?.nativeTurnId);
    Assert.areEqual("session-1", (await host.messages.findAsync(ChatEngineTests.replyId(second)))?.provenance?.nativeSessionId);

    const scopes = [await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, second.sent.id, false)),
      await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, false))];
    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    const forked = (await ChatEngineTests.memberAsync(host, chat.id)).forkedSession;
    const fourth = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fourth"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fifth"));
    await host.engine.waitForIdle();

    Assert.areEqual("true,null", scopes.map(t => String(t.keepsSession)).join());
    Assert.isTrue(result.sessionKept);
    Assert.areEqual("fork-1", forked?.nativeSessionId);
    Assert.areEqual("fake", forked?.kind);
    Assert.areEqual((await host.providerOfAsync()).id, forked?.providerId);
    Assert.areEqual(4, result.removedMessageIds.length);
    Assert.areEqual("session-1", host.adapter.forkRequests[0]?.nativeSessionId);
    Assert.areEqual("turn-1", host.adapter.forkRequests[0]?.lastTurnId);
    Assert.areEqual("fake", host.adapter.forkRequests[0]?.requested.kind);
    Assert.areEqual("New messages for @Helper since your last reply:\n\nUser: Fourth", host.adapter.requests[3]?.prompt);
    Assert.areEqual("fork-1", host.adapter.requests[3]?.resumeNativeSessionId);
    Assert.isNull(host.adapter.requests[3]?.resumeAt);
    Assert.isNull((await ChatEngineTests.memberAsync(host, chat.id)).forkedSession);
    Assert.areEqual("fork-1", (await host.messages.findAsync(ChatEngineTests.replyId(fourth)))?.provenance?.nativeSessionId);
    Assert.areEqual("fork-1", host.adapter.requests[4]?.resumeNativeSessionId);

    const whole = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, false));
    Assert.isFalse(whole.sessionKept);
    Assert.isNull((await ChatEngineTests.memberAsync(host, chat.id)).nativeSessionId);
    Assert.areEqual(1, host.adapter.forkRequests.length);
  }

  @TestMethod
  public async rewindsByResumingAtTheKeptTurnForAProviderThatForksWhenItResumes(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    const forked = (await ChatEngineTests.memberAsync(host, chat.id)).forkedSession;
    const third = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Third"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fourth"));
    await host.engine.waitForIdle();

    Assert.isTrue(result.sessionKept);
    Assert.areEqual("session-1", forked?.nativeSessionId);
    Assert.areEqual("turn-1", forked?.resumeAt);
    Assert.areEqual("session-1", host.adapter.requests[2]?.resumeNativeSessionId);
    Assert.areEqual("turn-1", host.adapter.requests[2]?.resumeAt);
    Assert.areEqual("fork-of-session-1-at-turn-1", (await host.messages.findAsync(ChatEngineTests.replyId(third)))?.provenance?.nativeSessionId);
    Assert.isNull((await ChatEngineTests.memberAsync(host, chat.id)).forkedSession);
    Assert.areEqual("fork-of-session-1-at-turn-1", host.adapter.requests[3]?.resumeNativeSessionId);
    Assert.isNull(host.adapter.requests[3]?.resumeAt);
  }

  @TestMethod
  public async keepsTheRewoundSessionsPointForTheMessageAfterOneStoppedUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    host.adapter.forksWhenResuming = true;
    const chat = await host.createChatAsync();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;

    const stopped = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Stopped"));
    await host.adapter.requested(3);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(stopped)));
    await host.engine.waitForIdle();
    const kept = await ChatEngineTests.memberAsync(host, chat.id);
    const unsent = await host.messages.findAsync(ChatEngineTests.replyId(stopped));
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, stopped.sent.id, false));
    const again = await ChatEngineTests.memberAsync(host, chat.id);
    host.adapter.holdUntilAbort = false;
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Next"));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([MessageStatus.Cancelled, null]), JSON.stringify([unsent?.status, unsent?.provenance?.nativeSessionId]));
    Assert.areEqual(JSON.stringify(["turn-1", "turn-1"]), JSON.stringify([kept.forkedSession?.resumeAt, again.forkedSession?.resumeAt]));
    Assert.areEqual(JSON.stringify(["session-1", "turn-1"]), JSON.stringify([host.adapter.requests[3]?.resumeNativeSessionId, host.adapter.requests[3]?.resumeAt]));
  }

  @TestMethod
  public async bringsATeammateItsStoppedMessageAndTheOthersAgainAfterOneStoppedUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    const send = (text: string, teammateId: string): Promise<MessageSendResult> =>
      host.engine.sendAsync(new MessageSendParams(chat.id, text, null, null, [], [teammateId]));
    await send("@Ana plan the launch", ana.id);
    await host.engine.waitForIdle();
    await send("@Ben the launch moved to Friday", ben.id);
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;

    const stopped = await send("@Ana book the hall for Thursday", ana.id);
    await host.adapter.requested(3);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(stopped)));
    await host.engine.waitForIdle();
    host.adapter.holdUntilAbort = false;
    await send("@Ana go on now", ana.id);
    await host.engine.waitForIdle();

    const [, , unsent, next] = host.adapter.requests;
    Assert.areEqual(JSON.stringify(["session-1", true]), JSON.stringify([unsent?.resumeNativeSessionId, unsent?.prompt.includes("the launch moved to Friday")]));
    Assert.areEqual(JSON.stringify(["session-1", true, true, false]), JSON.stringify([next?.resumeNativeSessionId,
      next?.prompt.includes("the launch moved to Friday"), next?.prompt.includes("book the hall for Thursday"), next?.prompt.includes("plan the launch")]));
  }

  @TestMethod
  @TestData(false, null)
  @TestData(true, "session-1")
  public async keepsATeammatesEarlierSessionWhenAFreshOneStopsUnsent(answeredBefore: boolean, kept: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    if (answeredBefore) {
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana plan the launch", null, null, [], [ana.id]));
      await host.engine.waitForIdle();
    }
    host.adapter.unresumable = ["session-1"];
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;

    const stopped = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana book the hall for Thursday", null, null, [], [ana.id]));
    await host.adapter.requested(host.adapter.requests.length + 1);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(stopped)));
    await host.engine.waitForIdle();
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, ana.id));
    host.adapter.unresumable = [];
    host.adapter.holdUntilAbort = false;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana go on", null, null, [], [ana.id]));
    await host.engine.waitForIdle();

    const next = host.adapter.requests.at(-1);
    Assert.areEqual(JSON.stringify([kept, kept, true]), JSON.stringify([member?.nativeSessionId, next?.resumeNativeSessionId,
      next?.prompt.includes("book the hall for Thursday")]));
    const unsent = answeredBefore ? "session-2" : "session-1";
    Assert.isTrue(host.log.lines.includes(Resources.formatSessionEnded(chat.id, ana.id, unsent, Resources.sessionUnsentReason)));
  }

  @TestMethod
  public async keepsASessionSavedElsewhereWhileAFreshOneStopsUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const params = new ChatMemberParams(chat.id, ana.id);
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;
    host.adapter.holdTurn = async () => {
      await host.chats.setMemberSessionAsync(params, "elsewhere", true, provider.id);
    };

    const stopped = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana book the hall for Thursday", null, null, [], [ana.id]));
    await host.adapter.requested(1);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(stopped)));
    await host.engine.waitForIdle();

    const member = await host.chats.findMemberAsync(params);
    Assert.areEqual(JSON.stringify(["elsewhere", true]), JSON.stringify([member?.nativeSessionId, member?.resumedNativeSession]));
  }

  @TestMethod
  public async keepsAResetThatLandsWhileAStoppedStartPutsItsEarlierSessionBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const params = new ChatMemberParams(chat.id, ana.id);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana plan the launch", null, null, [], [ana.id]));
    await host.engine.waitForIdle();
    host.adapter.unresumable = ["session-1"];
    host.adapter.holdUntilAbort = true;
    host.adapter.sendsBeforeAbort = false;
    const find = host.chats.findMemberAsync.bind(host.chats);
    let reset: Promise<unknown> | null = null;
    host.adapter.holdTurn = async () => {
      host.chats.findMemberAsync = async (member, transaction) => {
        const found = await find(member, transaction);
        reset ??= host.chats.setMemberSessionAsync(params, null, false, null);
        return found;
      };
    };

    const stopped = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana book the hall for Thursday", null, null, [], [ana.id]));
    await host.adapter.requested(2);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(stopped)));
    await host.engine.waitForIdle();
    await reset;

    const member = await find(params);
    Assert.areEqual(JSON.stringify([null, false, true]), JSON.stringify([member?.nativeSessionId, member?.resumedNativeSession, !Object.isNull(reset)]));
  }

  @TestMethod
  public async keepsATeammatesSessionWhenItsMessageFailsUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const member = new ChatMemberParams(chat.id, ana.id);
    const sendAsync = async (text: string): Promise<string | undefined> => {
      const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, text, null, null, [], [ana.id]));
      await host.engine.waitForIdle();
      return (await host.messages.findAsync(ChatEngineTests.replyId(sent)))?.status;
    };
    await sendAsync("@Ana plan the launch");
    const run = host.adapter.runTurn.bind(host.adapter);
    const resumed: (string | null)[] = [];
    host.adapter.runTurn = request => {
      resumed.push(request.resumeNativeSessionId);
      const observed = new ObservedSettings(null, null, null, null);
      return Promise.resolve(new TurnResult(TurnOutcome.Failed, request.resumeNativeSessionId, observed, "stopped", null, null, null, null, false));
    };

    const statuses = [await sendAsync("@Ana go on"), await sendAsync("@Ana go on now")];
    const kept = (await host.chats.findMemberAsync(member))?.nativeSessionId;
    host.adapter.runTurn = run;
    await sendAsync("@Ana finish");

    Assert.areEqual(JSON.stringify([MessageStatus.Failed, MessageStatus.Failed]), JSON.stringify(statuses));
    Assert.areEqual(JSON.stringify(["session-1", "session-1"]), JSON.stringify(resumed));
    Assert.areEqual(JSON.stringify(["session-1", "session-1"]), JSON.stringify([kept, host.adapter.requests.at(-1)?.resumeNativeSessionId]));
  }

  @TestMethod
  public async bringsATeammateItsFailedMessageAndTheOthersAgainAfterOneFailedUnsent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    const ben = await host.teammates.createAsync(new TeammateCreateParams("Ben", null, provider.id, Harness.Provider, null, null));
    const sendAsync = async (text: string, teammateId: string): Promise<void> => {
      await host.engine.sendAsync(new MessageSendParams(chat.id, text, null, null, [], [teammateId]));
      await host.engine.waitForIdle();
    };
    await sendAsync("@Ana plan the launch", ana.id);
    await sendAsync("@Ben the launch moved to Friday", ben.id);
    const run = host.adapter.runTurn.bind(host.adapter);
    host.adapter.runTurn = request => Promise.resolve(new TurnResult(TurnOutcome.Failed, request.resumeNativeSessionId, new ObservedSettings(null, null, null, null), "refused",
      null, null, null, null, false));
    await sendAsync("@Ana book the hall for Thursday", ana.id);
    host.adapter.runTurn = run;
    await sendAsync("@Ana go on now", ana.id);

    const next = host.adapter.requests.at(-1);
    Assert.areEqual(JSON.stringify(["session-1", true, true, false]), JSON.stringify([next?.resumeNativeSessionId, next?.prompt.includes("the launch moved to Friday"),
      next?.prompt.includes("book the hall for Thursday"), next?.prompt.includes("plan the launch")]));
  }

  @TestMethod
  @TestData("stop", null, true)
  @TestData("stop", null, false)
  @TestData("stop", "session-1", true)
  @TestData("stop", "session-1", false)
  @TestData("quit", null, true)
  @TestData("quit", null, false)
  @TestData("quit", "session-1", true)
  @TestData("quit", "session-1", false)
  @TestData("fail", null, true)
  @TestData("fail", null, false)
  @TestData("fail", "session-1", true)
  @TestData("fail", "session-1", false)
  @TestData("begin", null, true)
  @TestData("throw", null, true)
  @TestData("refuse", null, true)
  public async keepsATeammatesSessionWhenItsReplyEndsBeforeItsProviderBegins(how: string, named: string | null, isSent: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ana = await host.teammates.createAsync(new TeammateCreateParams("Ana", null, provider.id, Harness.Provider, null, null));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana plan the launch", null, null, [], [ana.id]));
    await host.engine.waitForIdle();
    const run = host.adapter.runTurn.bind(host.adapter);
    const started = Promise.withResolvers<void>();
    const startless = how === "fail" || how === "refuse";
    host.adapter.runTurn = async (_request, listener, signal) => {
      const stopped = new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      if (how === "begin")
        await listener.onStartedAsync(new TurnStart(null, false));
      started.resolve();
      if (!startless)
        await stopped;
      if (how === "throw" || how === "refuse")
        throw new Error("The program ended");
      return new TurnResult(startless ? TurnOutcome.Failed : TurnOutcome.Interrupted, named, new ObservedSettings(null, null, null, null),
        startless ? "The program did not start" : null, null, null, null, null, isSent);
    };

    const cut = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana book the hall for Thursday", null, null, [], [ana.id]));
    await started.promise;
    if (how === "quit")
      await host.engine.shutdown();
    else if (!startless)
      await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(cut)));
    await host.engine.waitForIdle();
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, ana.id));
    Assert.areEqual(JSON.stringify(["session-1", provider.id]), JSON.stringify([member?.nativeSessionId, member?.sessionProviderId]));
    if (how === "quit")
      return;

    host.adapter.runTurn = run;
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ana go on", null, null, [], [ana.id]));
    await host.engine.waitForIdle();
    const next = host.adapter.requests.at(-1);
    Assert.areEqual(JSON.stringify(["session-1", Object.isNull(named) || !isSent, false]), JSON.stringify([next?.resumeNativeSessionId,
      next?.prompt.includes("book the hall for Thursday"), next?.prompt.includes("plan the launch")]));
  }

  @TestMethod
  public async rewindsWithTheTranscriptWhenTheSessionCannotBeForked(): Promise<void> {
    await using host = await CoreHost.createAsync(true);
    const chat = await host.createChatAsync();
    const send = async (text: string): Promise<MessageSendResult> => host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, text));
    const rewindTo = (messageId: string): Promise<ChatRewindResult> =>
      host.engine.rewindAsync(new ChatRewindParams(chat.id, messageId, false));

    await send("First");
    await host.engine.waitForIdle();
    const second = await send("Second");
    await host.engine.waitForIdle();
    host.adapter.forkFailure = new Error("no such thread");
    const refused = await rewindTo(second.sent.id);
    Assert.isFalse(refused.sessionKept);
    Assert.isNull((await ChatEngineTests.memberAsync(host, chat.id)).nativeSessionId);
    Assert.areEqual(1, host.adapter.forkRequests.length);
    host.adapter.forkFailure = null;

    host.adapter.reportsTurnIds = false;
    await send("Third");
    await host.engine.waitForIdle();
    host.adapter.reportsTurnIds = true;
    const fourth = await send("Fourth");
    await host.engine.waitForIdle();
    Assert.isFalse((await rewindTo(fourth.sent.id)).sessionKept);
    Assert.areEqual(1, host.adapter.forkRequests.length);

    const fifth = await send("Fifth");
    await host.engine.waitForIdle();
    const sixth = await send("Sixth");
    await host.engine.waitForIdle();
    Assert.areNotEqual((await host.messages.findAsync(ChatEngineTests.replyId(fifth)))?.provenance?.nativeSessionId,
      (await host.messages.findAsync(ChatEngineTests.replyId(fourth)))?.provenance?.nativeSessionId);
    Assert.isTrue((await rewindTo(sixth.sent.id)).sessionKept);
    Assert.areEqual(2, host.adapter.forkRequests.length);

    const provider = await host.createProviderAsync();
    const seventh = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Seventh", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    const eighth = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Eighth", null, null),
      new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();
    Assert.areEqual(provider.id, (await host.messages.findAsync(ChatEngineTests.replyId(seventh)))?.provenance?.providerId);
    Assert.areEqual("fork-2", (await ChatEngineTests.memberAsync(host, chat.id)).forkedSession?.nativeSessionId);
    Assert.areNotEqual("fork-2", (await host.messages.findAsync(ChatEngineTests.replyId(seventh)))?.provenance?.nativeSessionId);
    Assert.areEqual((await host.messages.findAsync(ChatEngineTests.replyId(seventh)))?.provenance?.nativeSessionId,
      (await host.messages.findAsync(ChatEngineTests.replyId(eighth)))?.provenance?.nativeSessionId);
    await host.providers.deleteAsync(new ProviderIdParams(provider.id));
    Assert.isFalse((await rewindTo(eighth.sent.id)).sessionKept);
    Assert.areEqual(2, host.adapter.forkRequests.length);

    const ninth = await send("Ninth");
    await host.engine.waitForIdle();
    const foreign = await ChatEngineTests.replyOfAsync(host, ninth);
    Assert.isNotNull(foreign.provenance);
    const provenance = new Provenance(null, new RequestedSettings("gone", null, null), foreign.provenance.observed, "s-gone", false, "t-gone");
    await host.messages.updateAsync(foreign.withProvenance(provenance));
    const tenth = await send("Tenth");
    await host.engine.waitForIdle();
    Assert.isFalse((await rewindTo(tenth.sent.id)).sessionKept);
    Assert.areEqual(2, host.adapter.forkRequests.length);

    const eleventh = await send("Eleventh");
    await host.engine.waitForIdle();
    const other = await host.createProviderAsync("fake", "Other");
    const twelfth = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Twelfth", null, null),
      new RequestedSettings("fake", null, null), other.id));
    await host.engine.waitForIdle();
    Assert.areNotEqual((await host.messages.findAsync(ChatEngineTests.replyId(eleventh)))?.provenance?.nativeSessionId,
      (await host.messages.findAsync(ChatEngineTests.replyId(twelfth)))?.provenance?.nativeSessionId);
    Assert.isFalse((await rewindTo(twelfth.sent.id)).sessionKept);
    Assert.areEqual(2, host.adapter.forkRequests.length);
  }

  @TestMethod
  public async rewindsWithoutFilesBeforeAnyCheckpointAndWithoutAPreambleWhenNothingIsLeft(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    host.checkpoints.captureOutcome = CaptureOutcome.FolderMissing;
    host.adapter.detailTexts = [];
    const first = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "x".repeat(30_000)));
    await host.engine.waitForIdle();
    host.adapter.detailTexts = ["Working"];
    const second = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();

    const partial = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, true));
    const third = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Third"));
    await host.engine.waitForIdle();
    const whole = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, false));
    const fourth = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fourth"));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Fifth"));
    await host.engine.waitForIdle();

    Assert.isNull(partial.restoredFiles);
    Assert.areEqual(Resources.noCheckpointRefusal, partial.restoreRefusal);
    Assert.isNull(whole.restoreRefusal);
    Assert.areEqual(0, host.checkpoints.previews.length);
    Assert.areEqual(2, partial.removedMessageIds.length);
    Assert.isTrue(host.adapter.requests[2]?.prompt.includes("Earlier messages were omitted") ?? false);
    Assert.isTrue((host.adapter.requests[2]?.prompt.length ?? 0) < 25_000);
    Assert.areEqual(4, whole.removedMessageIds.length);
    Assert.areEqual("You are @Helper, a teammate in this TeamRun chat. What was said before:\n\nUser: Fourth", host.adapter.requests[3]?.prompt);
    Assert.isNull(host.adapter.requests[3]?.resumeNativeSessionId);
    Assert.areEqual((await host.messages.findAsync(ChatEngineTests.replyId(fourth)))?.provenance?.nativeSessionId,
      host.adapter.requests[4]?.resumeNativeSessionId);
    const left = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.User);
    Assert.areEqual("Fourth,Fifth", left.map(t => t.details[0]?.text).join(","));
    Assert.isFalse(Object.isNull(ChatEngineTests.replyId(third)));
  }

  @TestMethod
  public async rejectsRewindsOfUnknownOrForeignMessagesAndOpenReplies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync(await host.openProjectAsync("beta"));
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, other.id, "Elsewhere"));
    await host.engine.waitForIdle();
    const rewind = (chatId: string, messageId: string): Promise<unknown> =>
      host.engine.rewindAsync(new ChatRewindParams(chatId, messageId, false));

    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => rewind("nope", sent.sent.id), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => rewind(chat.id, "nope"), ServiceException)).info.name);
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => rewind(chat.id, sent.sent.id), ServiceException)).info.name);
    await host.context.database.connection.executeAsync(new SqlQuery("PRAGMA foreign_keys = OFF"));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM projects WHERE id = ?", [other.projectId]));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => rewind(other.id, sent.sent.id), ServiceException)).info.name);
    host.adapter.holdUntilAbort = true;
    const held = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hold"));
    Assert.areEqual(ErrorCode.Conflict, (await Assert.throwsAsync(() => rewind(chat.id, held.sent.id), ServiceException)).info.name);
    await host.engine.cancelAsync(new MessageIdParams(ChatEngineTests.replyId(held)));
    await host.engine.waitForIdle();
  }

  @TestMethod
  public async runsEachTurnInTheChatsFolderMakingItAgainWhenItIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    rmSync(ChatEngineTests.folderOf(chat), { recursive: true });

    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chat.id, "Hello"));
    await host.engine.waitForIdle();

    Assert.areEqual(chat.folder, host.adapter.requests[0]?.workingDirectory);
    Assert.isTrue(existsSync(join(ChatEngineTests.folderOf(chat), ".git", "HEAD")));
    Assert.areEqual(`${chat.id} ${chat.folder}`, `${host.checkpoints.captures[0]?.folder.identity} ${host.checkpoints.captures[0]?.folder.path}`);
  }

  @TestMethod
  public async readsAnImageAReplyDrewFromTheChatsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    mkdirSync(join(ChatEngineTests.folderOf(chat), "out"));
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(4)]);
    writeFileSync(join(ChatEngineTests.folderOf(chat), "out", "drawn.png"), png);
    const message = new Message("reply", chat.id, 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Drew ![chart](out/drawn.png).", null, "t")], null, "t", null, "t");
    await host.messages.insertAsync(message);
    const [path] = new WrittenImageReader().markdownImagePathsOf(message, ChatEngineTests.folderOf(chat));
    Assert.isDefined(path);
    rmSync(join(ChatEngineTests.folderOf(chat), ".git"), { recursive: true });

    const read = await ChatEngineTests.succeedAsync(host, MethodName.WrittenImageRead, new WrittenImageReadParams(chat.id, "reply", path).toJson());

    Assert.areEqual(png.toString("base64"), AttachmentContent.fromJson(read).data);
    Assert.isFalse(existsSync(join(ChatEngineTests.folderOf(chat), ".git")));
  }

  private static async sendRefusedAsync(host: CoreHost, chatId: string, outcome: CaptureOutcome | null): Promise<Message | null> {
    host.checkpoints.captureOutcome = outcome;
    const sent = await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chatId, "Go on"));
    await host.engine.waitForIdle();
    return await host.messages.findAsync(sent.replies[0]?.id ?? String.empty);
  }

  private static checkpointNoteOf(reply: Message | null): string {
    return JSON.stringify(reply?.details.find(t => t.kind === DetailKind.Note)?.payload ?? null);
  }

  private static checkpointNote(reason: string, repeated: boolean): string {
    return JSON.stringify({ source: Resources.workingTreeSource, changesNote: true, partialEvidence: true, checkpointReason: reason, ...repeated ? { repeated: true } : {} });
  }

  private static commitBeforeTurn(source: GitRepository): void {
    source.git("add", "-A");
    execFileSync("git", ["commit", "-qm", "original"], {
      cwd: source.path,
      env: { ...process.env, GIT_COMMITTER_DATE: "2020-01-01T00:00:00Z" },
      windowsHide: true
    });
  }

  private static folder(path: string, files: Readonly<Record<string, string>>): string {
    mkdirSync(path, { recursive: true });
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(join(path, name, ".."), { recursive: true });
      writeFileSync(join(path, name), content);
    }
    return path;
  }

  private static posted(id: string): QuestionAsk {
    return new QuestionAsk(id, "request_user_input_async", [
      new ApprovalQuestion("0", "", "Which platform?\nPick one", [new QuestionOption("Desktop app", ""), new QuestionOption("Web", "")], false, true, false),
      new ApprovalQuestion("1", "", "Anything else?", [], false, true, false)
    ]);
  }

  private static postedSecret(id: string): QuestionAsk {
    return new QuestionAsk(id, "request_user_input_async", [
      new ApprovalQuestion("0", "", "Which platform?\nPick one", [new QuestionOption("Desktop app", ""), new QuestionOption("Web", "")], false, true, false),
      new ApprovalQuestion("1", "", "Your token?", [], false, true, true)
    ]);
  }

  private static async postsAsync(host: CoreHost, chatId: string, count: number): Promise<readonly Approval[]> {
    await host.until(`${count} approvals`, async () => (await host.approvals.listAsync(new ChatIdParams(chatId))).length === count, host.runs());
    return [...await host.approvals.listAsync(new ChatIdParams(chatId))].sort((a, b) => JSON.stringify(a.payload).localeCompare(JSON.stringify(b.payload)));
  }

  private static async replyOfAsync(host: CoreHost, sent: MessageSendResult): Promise<Message> {
    const reply = await host.messages.findAsync(sent.replies.at(0)?.id ?? String.empty);
    if (Object.isNull(reply))
      throw new Error("The send's first reply is not stored.");
    return reply;
  }

  private static async keysAskedAsync(host: CoreHost, chatId: string): Promise<Approval> {
    host.adapter.approvalAsk = ChatEngineTests.keysAsk;
    await host.engine.sendAsync(await ChatEngineTests.paramsAsync(host, chatId, "Type it"));
    await host.until("the approval", async () => (await host.approvals.listAsync(new ChatIdParams(chatId))).length === 1, host.runs());
    return Listed.at(await host.approvals.listAsync(new ChatIdParams(chatId)), 0);
  }

  private static async lateKeysAsync(host: CoreHost, chatId: string, teammate: Teammate | null): Promise<Approval> {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await host.messages.insertAsync(new Message("ended", chatId, 1, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance, "t", "t", "t", [],
      teammate?.id ?? null, teammate?.name ?? null));
    const ask = ChatEngineTests.keysAsk;
    const late = new Approval("late", "ended", ask.kind, ask.nativeKind, ask.summary, ask.payload, ask.options, ApprovalStatus.Pending, null, "t", null,
      [], null, false, [], [], ask.hidden);
    await host.approvals.insertAsync(late);
    return late;
  }

  private static async writeBackAsync(host: CoreHost): Promise<void> {
    await host.context.database.connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
  }

  private static databaseBytes(host: CoreHost): string {
    const file = join(host.directory.path, TestDatabase.FILE_NAME);
    return [file, `${file}-wal`].map(t => readFileSync(t).toString("latin1")).join("");
  }

  private static async memberAsync(host: CoreHost, chatId: string): Promise<ChatMember> {
    const [member] = await host.chats.listMembersAsync(new ChatIdParams(chatId));
    Assert.isDefined(member);
    return member;
  }

  private static replyId(sent: MessageSendResult): string {
    return Listed.at(sent.replies, 0).id;
  }

  private static async messageAsync(host: CoreHost, id: string): Promise<Message> {
    const message = await host.messages.findAsync(id);
    Assert.isNotNull(message);
    return message;
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }

  private static list(chatId: string): MessageListParams {
    return new MessageListParams(chatId, null);
  }

  private static async rejection(promise: Promise<unknown>): Promise<ServiceException> {
    try {
      await promise;
    }
    catch (error) {
      if (error instanceof ServiceException)
        return error;
      throw error;
    }
    throw new Error("The promise did not reject.");
  }

  private static folderOf(chat: Chat): string {
    const folder = chat.folder;
    Assert.isNotNull(folder);
    return folder;
  }

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }
}
