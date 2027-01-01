/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { DeleteFolderOutcome, type DeleteFolderRequest, DeleteFolderResult, RestoreOutcome } from "@noldova/checkpoints.protocol";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, OwedRemovalKind, ProjectActivity, Resources, TimeoutException } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  ChatCreateParams,
  ChatIdParams,
  ChatMemberParams,
  ChatMoveParams,
  ChatRewindParams,
  type ChatRewindScope,
  DetailKind,
  ErrorCode,
  EventName,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageListParams,
  MessageSender,
  MessageSendParams,
  MessageStatus,
  MethodName,
  ProjectIdParams,
  Request,
  RequestedSettings,
  Resources as ProtocolResources,
  TeammateCreateParams,
  TeammateIdParams,
  TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class KeptSessionsTests {
  @TestMethod
  public async closesEachKindsSessionsOfTheDeletedChatAndKeepsTheOtherChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = new FakeProviderAdapter("other");
    host.registry.register(other);
    const closed: string[] = [];
    host.adapter.closeSessions = ids => KeptSessionsTests.record(closed, "fake", ids);
    other.closeSessions = ids => KeptSessionsTests.record(closed, "other", ids);
    const deleted = await host.createChatAsync();
    const kept = await host.createChatAsync();
    await KeptSessionsTests.replyAsync(host, deleted.id, "fake");
    await KeptSessionsTests.replyAsync(host, deleted.id, "fake");
    await KeptSessionsTests.replyAsync(host, deleted.id, "other");
    await KeptSessionsTests.replyAsync(host, kept.id, "fake");
    const expected = [await KeptSessionsTests.sessionsOfAsync(host, deleted.id, "fake"), await KeptSessionsTests.sessionsOfAsync(host, deleted.id, "other"),
      await KeptSessionsTests.sessionsOfAsync(host, kept.id, "fake")];

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(deleted.id).toJson());
    const afterDelete = closed.join(";");
    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(kept.id).toJson());

    Assert.isFalse(expected.includes(""));
    Assert.areEqual(`fake ${expected[0]};other ${expected[1]}`, afterDelete);
    Assert.areEqual(`${afterDelete};fake ${expected[2]}`, closed.join(";"));
  }

  @TestMethod
  public async closesTheSessionsOfTheChatsOfAForgottenProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const closed: string[] = [];
    host.adapter.closeSessions = ids => KeptSessionsTests.record(closed, "fake", ids);
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    await KeptSessionsTests.replyAsync(host, chat.id, "fake");
    const expected = await KeptSessionsTests.sessionsOfAsync(host, chat.id, "fake");

    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    Assert.areEqual(`fake ${expected}`, closed.join(";"));
  }

  @TestMethod
  public async logsAKindThatFailsToCloseTheSessions(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.closeSessions = () => Promise.reject(new TypeError("Fixture close failed"));
    const chat = await host.createChatAsync();
    await KeptSessionsTests.replyAsync(host, chat.id, "fake");

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    await host.until("the failed close is logged", () => host.log.besidesSessions.length > 0);

    Assert.areEqual(Resources.formatKeptSessionsNotClosed("fake", "TypeError"), host.log.besidesSessions.join("\n"));
  }

  @TestMethod
  public async closesNothingForAChatWithoutTurnsOrAKindWithoutKeptSessions(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = new FakeProviderAdapter("other");
    host.registry.register(other);
    const closed: string[] = [];
    host.adapter.closeSessions = ids => KeptSessionsTests.record(closed, "fake", ids);
    const quiet = await host.createChatAsync();
    const chat = await host.createChatAsync();
    await KeptSessionsTests.replyAsync(host, chat.id, "other");

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(quiet.id).toJson());
    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.areEqual("", closed.join(";"));
    Assert.areEqual("", host.log.besidesSessions.join("\n"));
  }

  @TestMethod
  public async deletesTheChatAndClosesNothingForAKindNoLongerRegistered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = new FakeProviderAdapter("other");
    host.registry.register(other);
    const closed: string[] = [];
    other.closeSessions = ids => KeptSessionsTests.record(closed, "other", ids);
    const chat = await host.createChatAsync();
    await KeptSessionsTests.replyAsync(host, chat.id, "other");
    host.registry.unregister("other");

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.areEqual(JSON.stringify([[chat.id], ""]), JSON.stringify([KeptSessionsTests.deletedChats(host), closed.join(";")]));
  }

  @TestMethod
  public async deletesTheChatAndLogsAKindWhoseCloseThrows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.closeSessions = () => {
      throw new TypeError("Fixture close threw");
    };
    const chat = await host.createChatAsync();
    await KeptSessionsTests.replyAsync(host, chat.id, "fake");

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    await host.until("the thrown close is logged", () => host.log.besidesSessions.length > 0);

    Assert.areEqual(JSON.stringify([[chat.id], Resources.formatKeptSessionsNotClosed("fake", "TypeError")]),
      JSON.stringify([KeptSessionsTests.deletedChats(host), host.log.besidesSessions.join("\n")]));
  }

  @TestMethod
  public async rewindsTheChatsFolderToTheCheckpointBeforeTheRemovedReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.adapter.writeFiles = { "notes.md": "first\n" };
    await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.adapter.writeFiles = { "notes.md": "second\n" };
    const second = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();

    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, true));

    Assert.areEqual(1, result.restoredFiles);
    Assert.areEqual("first\n", readFileSync(join(folder, "notes.md"), "utf8"));
    Assert.areEqual(`${chat.id} ${chat.folder}`, `${host.checkpoints.previews[0]?.folder.identity} ${host.checkpoints.previews[0]?.folder.path}`);
    Assert.isTrue(existsSync(join(folder, ".git", "HEAD")));
  }

  @TestMethod
  public async holdsTheFolderAgainstRepliesAndMovesUntilARestoreThatOutlivedItsDeadlineEndsAndLogsHowItEnded(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.adapter.writeFiles = { "notes.md": "first\n" };
    await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.adapter.writeFiles = { "notes.md": "second\n" };
    const second = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    host.checkpoints.holds = "restore";
    host.checkpoints.isAbortIgnored = true;
    const rewinding = host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, true));
    await host.until("the restore", () => host.checkpoints.restores.length === 1);
    host.timer.advance(Resources.checkpointDeadline);
    const rewound = await rewinding;
    const held = host.context.projectActivity.tryEnterTurn(folder);
    const refusal = Assert.throws(() => host.context.projectActivity.requireIdle(folder), ServiceException).message;
    host.checkpoints.holds = null;
    const earlier = host.log.lines.length;

    host.checkpoints.settleHeldRestores(null);
    await host.until("the late restore's end", () => host.log.lines.length > earlier);

    const turn = host.context.projectActivity.tryEnterTurn(folder);
    Assert.isNotNull(turn);
    host.context.projectActivity.leave(turn);
    Assert.areEqual(`${Resources.restoreTimedOut} null ${Resources.formatRestoreFinishing(ProjectActivity.rootOf(folder))}`, `${rewound.restoreRefusal} ${String(held)} ${refusal}`);
    Assert.areEqual(Resources.formatLateRestoreEnded(chat.id, RestoreOutcome.Restored.value), host.log.lines.slice(earlier).join("\n"));
  }

  @TestMethod
  public async putsBackOnlyTheRepliesFilesPastALaterReplyThatFailedBeforeItsTurn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.adapter.writeFiles = { "notes.md": "first\n" };
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.context.instructionEdits.readTextsAsync = () => Promise.reject(new Error("The edits can't be read."));
    const second = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "Second"));
    const error = await Assert.throwsAsync(() => host.engine.waitForIdle(), Error);
    const failed = await host.messages.findAsync(second.replies[0]?.id ?? String.empty);
    writeFileSync(join(folder, "own.md"), "mine\n");

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, true));
    const result = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

    Assert.areEqual("The edits can't be read.", error.message);
    Assert.areEqual(`${MessageStatus.Failed} true`, `${failed?.status} ${Object.isString(failed?.startedAt)}`);
    Assert.areEqual("null 2 null", KeptSessionsTests.scopeText(scope));
    Assert.isNull(result.restoreRefusal);
    Assert.areEqual("false mine\n", `${existsSync(join(folder, "notes.md"))} ${readFileSync(join(folder, "own.md"), "utf8")}`);
  }

  @TestMethod
  public async answersWhyARewindPutsBackTheWholeFolderOrNoFilesOnlyForARestoreItWouldRun(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    host.checkpoints.captureError = new Error("capture");
    const second = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);
    const scope = async (from: ChatEngine, messageId: string, restoreFiles: boolean): Promise<string> =>
      KeptSessionsTests.scopeText(await from.rewindScopeAsync(new ChatRewindParams(chat.id, messageId, restoreFiles)));

    const answers = [await scope(host.engine, first.sent.id, true), await scope(host.engine, first.sent.id, false), await scope(engine, first.sent.id, true),
      await scope(host.engine, second.sent.id, true)];
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", [second.replies[0]?.id ?? String.empty]));
    answers.push(await scope(host.engine, second.sent.id, true));
    const unknown = await Assert.throwsAsync(() => scope(host.engine, "nope", true), ServiceException);
    const foreign = await Assert.throwsAsync(() => host.engine.rewindScopeAsync(new ChatRewindParams(other.id, first.sent.id, true)), ServiceException);
    const refused = await engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, true));

    const noCopy = "TeamRun saved no copy of the files before this message.";
    Assert.areEqual(["TeamRun can't tell every file those replies changed, so the whole folder goes back. Your own changes since then are undone too. 2 null", "null 2 null",
      `null 2 ${noCopy}`, `null 1 ${noCopy}`, "null 0 There is no reply to undo."].join("|"), answers.join("|"));
    Assert.areEqual(`${ErrorCode.NotFound} ${ErrorCode.NotFound}`, `${unknown.info.name} ${foreign.info.name}`);
    Assert.areEqual(`null ${Resources.noCheckpointRefusal}`, `${refused.restoredFiles} ${refused.restoreRefusal}`);
  }

  @TestMethod
  @TestData(true, "null,true,null")
  @TestData(false, "null,false,null")
  public async answersWhetherTheNextReplyStillKnowsWhatWasSaidBefore(supportsFork: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync(supportsFork);
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const provider = await host.providerOfAsync();
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "Second"));
    await host.engine.waitForIdle();
    const third = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob check it", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const known: (boolean | null)[] = [];
    for (const { sent } of [first, second, third])
      known.push((await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, sent.id, true))).keepsSession);

    Assert.areEqual(expected, known.map(t => String(t)).join());
    Assert.areEqual(0, host.adapter.forkRequests.length);
  }

  @TestMethod
  public async countsOnlyTheRepliesTheChatShowsWhenAWakesReplySaysNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const reply = Listed.at(first.replies, 0);
    const wake = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, "t");
    const texts = [null, ".", "The tests pass."];
    for (const [index, text] of texts.entries())
      await host.messages.insertAsync(new Message(`w${index}`, chat.id, reply.sequence + 1 + index, MessageAuthor.Provider, reply.id, MessageStatus.Completed,
        Object.isNull(text) ? [wake] : [wake, new MessageDetail(1, DetailKind.Text, text, null, "t")], reply.provenance, "t", "t", "t"));
    const counts: (number | null)[] = [];
    for (const emptyTexts of [null, [], ["."]])
      counts.push((await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, false, emptyTexts))).replies);
    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, false));

    Assert.areEqual("4,3,2", counts.join());
    Assert.areEqual([first.sent.id, reply.id, "w0", "w1", "w2"].join(), rewound.removedMessageIds.join());
  }

  @TestMethod
  @TestData("reply", "reply,steered", "none", Resources.rewindToReplyReason)
  @TestData(null, "reply,steered", "none", Resources.rewindToReplyReason)
  @TestData("elsewhere", "elsewhere,reply,steered", "none", Resources.rewindToAskedReason)
  @TestData("outside", "outside,reply,steered", "none", Resources.rewindToAskedReason)
  @TestData("woken", "woken,reply,steered", "none", Resources.rewindToAskedReason)
  @TestData("reminded", "reminded,reply,steered", "none", Resources.rewindToAskedReason)
  @TestData("beside", "beside,reply,steered", "beside", Resources.rewindToAskedReason)
  @TestData("missing", "steered", "none", null)
  public async goesBackToWhereTheReplyAMessageWasSentIntoBeganAndOffersOnlyThePersonsOwnWordsBack(asked: string | null, removed: string, draft: string,
    reason: string | null): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const earlier = Listed.at(first.replies, 0);
    const senders: Readonly<Record<string, MessageSender>> = { elsewhere: new MessageSender("c9", "t9", "Ada"),
      outside: new MessageSender("c9", null, "Ada", true), beside: new MessageSender(chat.id, null, "Ada"),
      reminded: new MessageSender(chat.id, null, "TeamRun") };
    const wakeReplies = [{ name: "Ada", status: MessageStatus.Completed, text: "Done" }];
    const payloads: Readonly<Record<string, JsonValue>> = { woken: { source: ProtocolResources.chatWakeSource, wakeChatId: "c9", wakeReplies },
      reminded: { source: ProtocolResources.chatWakeSource } };
    const answered = asked === "reply" ? earlier.id : asked;
    if (!Object.isNull(asked) && !["reply", "missing"].includes(asked))
      await host.messages.insertAsync(new Message(asked, chat.id, earlier.sequence + 1, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Ask", payloads[asked] ?? null, "t")], null, "t", null, "t", [], null, null, [], senders[asked] ?? null));
    if (asked !== "missing")
      await host.messages.insertAsync(new Message("reply", chat.id, earlier.sequence + 2, MessageAuthor.Provider, answered, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Done", null, "t")], earlier.provenance, "t", "t", "t"));
    await host.messages.insertAsync(new Message("steered", chat.id, earlier.sequence + 3, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Also do B", { steeredInto: "reply" }, "t")], null, "t", null, "t"));

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, "steered", false));
    const rewound = await host.engine.rewindAsync(new ChatRewindParams(chat.id, "steered", false));

    Assert.areEqual(reason, scope.startReason);
    Assert.areEqual(removed, rewound.removedMessageIds.join(","));
    Assert.areEqual(draft, rewound.draft?.id ?? "none");
  }

  @TestMethod
  public async leavesOutTheReplyThatWaitedForAnUrgentMessageTheRunningReplyRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const reply = Listed.at(first.replies, 0);
    for (const [index, payload] of [{ readBy: reply.id }, { source: "wake" }].entries())
      await host.messages.insertAsync(new Message(`u${index}`, chat.id, reply.sequence + 1 + index, MessageAuthor.Provider, reply.id, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Note, "Read.", payload, "t")], reply.provenance, "t", null, "t"));

    const scope = await host.engine.rewindScopeAsync(new ChatRewindParams(chat.id, first.sent.id, false, null));

    Assert.areEqual(2, scope.replies);
  }

  @TestMethod
  public async countsAWakesReplyThatSaysNothingWhenTheChatShowsAQuestionOrASteeredMessageWithIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const first = await host.engine.sendAsync(await KeptSessionsTests.paramsAsync(host, chat.id, "First"));
    await host.engine.waitForIdle();
    const reply = Listed.at(first.replies, 0);
    const params = new ChatRewindParams(chat.id, first.sent.id, false, ["."]);
    const counts: (number | null)[] = [(await host.engine.rewindScopeAsync(params)).replies];
    const details = [new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, "t"),
      new MessageDetail(1, DetailKind.Text, ".", null, "t")];
    for (const index of [0, 1, 2])
      await host.messages.insertAsync(new Message(`w${index}`, chat.id, reply.sequence + 1 + index, MessageAuthor.Provider, reply.id, MessageStatus.Completed,
        details, reply.provenance, "t", "t", "t"));
    const option = new ApprovalOption("ok", "Ok", ApprovalOutcome.Approved, ApprovalScope.Once);
    const permission = new Approval("a1", "w1", ApprovalKind.Tool, "Bash", "Run", null, [option], ApprovalStatus.Pending, null, "t", null);
    counts.push((await host.engine.rewindScopeAsync(params)).replies);
    await host.approvals.insertAsync(permission);
    counts.push((await host.engine.rewindScopeAsync(params)).replies);
    await host.approvals.updateAsync(permission.withDecision("ok", "t2"));
    counts.push((await host.engine.rewindScopeAsync(params)).replies);
    await host.messages.insertAsync(new Message("s1", chat.id, reply.sequence + 4, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Wait for Bob.", { steeredInto: "w2" }, "t")], null, "t", null, "t"));
    counts.push((await host.engine.rewindScopeAsync(params)).replies);

    Assert.areEqual("1,1,2,2,3", counts.join());
  }

  @TestMethod
  public async deletesAChatWithItsFolderAndThatFoldersCheckpoints(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    writeFileSync(join(folder, "a.txt"), "a");
    const inProject = await host.createChatAsync();

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(inProject.id).toJson());

    Assert.isFalse(existsSync(folder));
    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.areEqual(chat.id, host.checkpoints.deletes.map(t => t.folder.identity).join(","));
  }

  @TestMethod
  public async removesTheScratchFolderOfADeletedChatAndOfEachChatOfAForgottenProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [chat, inProject, kept] = [await host.chats.createAsync(new ChatCreateParams(null, null)),
      await host.createChatAsync(project), await host.chats.createAsync(new ChatCreateParams(null, null))];
    for (const id of [chat.id, inProject.id, kept.id])
      writeFileSync(join(host.context.chatScratch.prepare(id), "probe.txt"), id);

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    Assert.areEqual(kept.id, host.context.chatScratch.list().join(","));
    Assert.areEqual(kept.id, readFileSync(join(host.context.chatScratch.pathOf(kept.id), "probe.txt"), "utf8"));
  }

  @TestMethod
  public async keepsAndLogsAScratchFolderThatCantBeRemovedAndStillDeletesTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    host.context.chatScratch.remove = (): void => {
      throw new Error("held");
    };

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.isNull(await host.chats.findAsync(chat.id));
    Assert.areEqual(Resources.formatScratchFolderKept(chat.id, "Error"), host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsTheFolderWhileItsCheckpointsAreHeldUpAndDeletesItAtTheNextStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.HeldUp;

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());
    const kept = existsSync(folder);
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.Deleted;
    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.isTrue(kept);
    Assert.isFalse(existsSync(folder));
    Assert.areEqual(`${chat.id},${chat.id}`, host.checkpoints.deletes.map(t => t.folder.identity).join(","));
    Assert.areEqual(Resources.formatChatFolderKept(chat.id, Resources.checkpointsHeldUp), host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsAndLogsAFolderWhoseCheckpointsTheSystemWontDelete(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.checkpoints.deleteError = new TypeError("held");

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.isTrue(existsSync(folder));
    Assert.areEqual(Resources.formatChatFolderKept(chat.id, "TypeError"), host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsAFolderWhoseCheckpointsArentDeletedInTimeAndLogsWhy(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    host.checkpoints.deleteError = new TimeoutException(Resources.deleteTimedOut);

    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(chat.id).toJson());

    Assert.isTrue(existsSync(folder));
    Assert.areEqual(Resources.formatChatFolderKept(chat.id, Resources.deleteTimedOut), host.log.lines.join("\n"));
  }

  @TestMethod
  public async deletesAForgottenProjectsCheckpointsAndNoOtherProjectsWhileItsChatsComeAndGo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [forgotten, kept] = [await host.openProjectAsync("alpha"), await host.openProjectAsync("beta")];
    const [gone, staying] = [await host.createChatAsync(forgotten), await host.createChatAsync(kept)];
    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(gone.id).toJson());
    await KeptSessionsTests.succeedAsync(host, MethodName.ChatDelete, new ChatIdParams(staying.id).toJson());
    const before = host.checkpoints.deletes.length;

    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(forgotten.id).toJson());

    Assert.areEqual(0, before);
    Assert.areEqual(JSON.stringify([[forgotten.id, forgotten.rootPath]]),
      JSON.stringify(host.checkpoints.deletes.map(t => [t.folder.identity, t.folder.path])));
    Assert.areEqual(String.empty, host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsAndLogsAForgottenProjectsCheckpointsAnInterruptedRestoreHoldsUp(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.HeldUp;

    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    Assert.areEqual(project.id, host.checkpoints.deletes.map(t => t.folder.identity).join(","));
    Assert.isNull(await host.projects.findAsync(project.id));
    Assert.areEqual(Resources.formatProjectCheckpointsKept(project.id, Resources.checkpointsHeldUpForProject), host.log.lines.join("\n"));
  }

  @TestMethod
  public async keepsAndLogsAForgottenProjectsCheckpointsThatFailOrTakeTooLongToDelete(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [failing, slow] = [await host.openProjectAsync("alpha"), await host.openProjectAsync("beta")];

    host.checkpoints.deleteError = new TypeError("held");
    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(failing.id).toJson());
    host.checkpoints.deleteError = new TimeoutException(Resources.deleteTimedOut);
    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(slow.id).toJson());

    Assert.areEqual([Resources.formatProjectCheckpointsKept(failing.id, "TypeError"),
      Resources.formatProjectCheckpointsKept(slow.id, Resources.projectDeleteTimedOut)].join("\n"),
      host.log.lines.join("\n"));
  }

  @TestMethod
  public async triesAForgottenProjectsCheckpointsAgainAtEachStartUntilTheyAreDeletedAndNeverThroughItsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const startAsync = async (): Promise<number> => {
      await host.engine.sweepFoldersAsync(new AbortController().signal);
      return (await host.context.owedRemovals.listAsync(OwedRemovalKind.ProjectCheckpoints)).length;
    };
    host.checkpoints.deleteError = new TypeError("held");
    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());

    const failed = await startAsync();
    host.checkpoints.deleteError = null;
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.HeldUp;
    const heldUp = await startAsync();
    host.checkpoints.deleteOutcome = DeleteFolderOutcome.Deleted;
    const deleted = await startAsync();
    await startAsync();

    Assert.areEqual("1,1,0", [failed, heldUp, deleted].join());
    Assert.areEqual([project.id, project.id, project.id].join(), host.checkpoints.storageDeletes.map(t => t.identity).join());
    Assert.areEqual(1, host.checkpoints.deletes.length, "Only the forget goes through the project's folder.");
    Assert.areEqual(["TypeError", "TypeError", Resources.checkpointsHeldUpForProject].map(t => Resources.formatProjectCheckpointsKept(project.id, t)).join("\n"),
      host.log.lines.join("\n"));
  }

  @TestMethod
  public async countsAProjectsOwnCheckpointsForItsForgetAndRefusesAnUnknownProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [counted, other] = [await host.openProjectAsync("alpha"), await host.openProjectAsync("beta")];
    const chat = await host.createChatAsync(counted);
    await KeptSessionsTests.replyAsync(host, chat.id, "fake");
    await KeptSessionsTests.replyAsync(host, chat.id, "fake");
    await KeptSessionsTests.replyAsync(host, (await host.createChatAsync(other)).id, "fake");

    const count = await KeptSessionsTests.succeedAsync(host, MethodName.ProjectCheckpointCount, new ProjectIdParams(counted.id).toJson());
    const unknown = await host.dispatcher.dispatch(new Request("r1", MethodName.ProjectCheckpointCount, new ProjectIdParams("missing").toJson()));

    Assert.areEqual(2, count);
    Assert.areEqual(JSON.stringify([[counted.id, counted.rootPath]]), JSON.stringify(host.checkpoints.lists.map(t => [t.folder.identity, t.folder.path])));
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
  }

  @TestMethod
  public async countsNoCheckpointsAndLogsWhyWhenTheListFailsOrTakesTooLong(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();

    host.checkpoints.listError = new TypeError("unreadable");
    const failed = await KeptSessionsTests.succeedAsync(host, MethodName.ProjectCheckpointCount, new ProjectIdParams(project.id).toJson());
    host.checkpoints.listError = new TimeoutException(Resources.listTimedOut);
    const late = await KeptSessionsTests.succeedAsync(host, MethodName.ProjectCheckpointCount, new ProjectIdParams(project.id).toJson());

    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([failed, late]));
    Assert.areEqual([Resources.formatProjectCheckpointsUncounted(project.id, "TypeError"),
      Resources.formatProjectCheckpointsUncounted(project.id, Resources.listTimedOut)]
      .join("\n"), host.log.lines.join("\n"));
  }

  @TestMethod
  public async deletesTheFolderAloneWithoutTheCheckpointsModule(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates,
      host.registry, host.events);
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const folder = chat.folder;
    Assert.isNotNull(folder);
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    await engine.releaseFolderAsync(chat.id);
    const project = await host.openProjectAsync();
    await engine.releaseProjectAsync(project);
    const count = await engine.countProjectCheckpointsAsync(project);

    Assert.isFalse(existsSync(folder));
    Assert.isNull(count);
    Assert.areEqual(0, host.checkpoints.deletes.length + host.checkpoints.lists.length);
  }

  @TestMethod
  public async finishesAtTheStartTheFoldersOfDeletedAndMovedChatsAndKeepsTheRest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [kept, deleted, moved] = [await host.chats.createAsync(new ChatCreateParams(null, null)),
      await host.chats.createAsync(new ChatCreateParams(null, null)), await host.chats.createAsync(new ChatCreateParams(null, null))];
    Assert.isDefined(kept);
    Assert.isDefined(deleted);
    Assert.isDefined(moved);
    const [keptFolder, deletedFolder, movedFolder] = [kept.folder, deleted.folder, moved.folder];
    Assert.isNotNull(keptFolder);
    Assert.isNotNull(deletedFolder);
    Assert.isNotNull(movedFolder);
    await host.chats.deleteAsync(new ChatIdParams(deleted.id));
    await host.chats.moveAsync(new ChatMoveParams(moved.id, project.id));
    mkdirSync(join(host.directory.path, "chats", "orphan"));

    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.isTrue(existsSync(keptFolder));
    Assert.isFalse(existsSync(deletedFolder) || existsSync(movedFolder));
    Assert.areEqual([kept.id, "orphan"].sort().join(","), KeptSessionsTests.foldersOf(host, "chats").join(","));
    Assert.areEqual([deleted.id, moved.id].sort().join(","), host.checkpoints.deletes.map(t => t.folder.identity).sort().join(","));
  }

  @TestMethod
  public async finishesAtTheStartTheScratchFoldersOfDeletedChatsAndKeepsTheRest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [kept, moved, deleted] = [await host.chats.createAsync(new ChatCreateParams(null, null)),
      await host.chats.createAsync(new ChatCreateParams(null, null)), await host.chats.createAsync(new ChatCreateParams(null, null))];
    await host.chats.deleteAsync(new ChatIdParams(deleted.id));
    await host.chats.moveAsync(new ChatMoveParams(moved.id, project.id));
    for (const id of [kept.id, moved.id, deleted.id, "orphan"])
      host.context.chatScratch.prepare(id);

    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.areEqual([kept.id, moved.id, "orphan"].sort().join(","), [...host.context.chatScratch.list()].sort().join(","));
  }

  @TestMethod
  public async stopsTheStartsRemovalsOnceTheSignalAbortsAndKeepsWhatIsLeftForTheNext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const deleted = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.deleteAsync(new ChatIdParams(deleted.id));
    await host.projects.forgetAsync(new ProjectIdParams(project.id));
    host.context.chatScratch.prepare(deleted.id);
    const stop = new AbortController();
    stop.abort();

    await host.engine.sweepFoldersAsync(stop.signal);
    const kept = [KeptSessionsTests.foldersOf(host, "scratch").join(), host.checkpoints.deletes.length, host.checkpoints.storageDeletes.length].join("|");
    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.areEqual(`${deleted.id}|0|0`, kept);
    Assert.areEqual(project.id, host.checkpoints.storageDeletes.map(t => t.identity).join());
    Assert.areEqual(deleted.id, host.checkpoints.deletes.map(t => t.folder.identity).join());
    Assert.areEqual(0, KeptSessionsTests.foldersOf(host, "scratch").length);
  }

  @TestMethod
  public async leavesTheFolderOfAForgottenProjectWithACutShortRestoreAsItIsAtAStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const edited = join(project.rootPath, "edited.txt");
    const requests: string[] = [];
    host.checkpoints.deleteFolderAsync = (request: DeleteFolderRequest): Promise<DeleteFolderResult> => {
      requests.push(request.folder.identity);
      writeFileSync(edited, "restored");
      return Promise.resolve(new DeleteFolderResult(DeleteFolderOutcome.HeldUp));
    };
    await KeptSessionsTests.succeedAsync(host, MethodName.ProjectForget, new ProjectIdParams(project.id).toJson());
    const restored = readFileSync(edited, "utf8");
    writeFileSync(edited, "edited later");

    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.areEqual("restored", restored);
    Assert.areEqual(project.id, requests.join());
    Assert.areEqual("edited later", readFileSync(edited, "utf8"));
  }

  @TestMethod
  public async removesNoFolderAndLogsWhyWhenItCantReadWhatDeletesWroteDown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const deleted = await host.chats.createAsync(new ChatCreateParams(null, null));
    await host.chats.deleteAsync(new ChatIdParams(deleted.id));
    host.context.owedRemovals.listAsync = () => Promise.reject(new TypeError("closed"));

    await host.engine.sweepFoldersAsync(new AbortController().signal);

    Assert.areEqual("The folders that go with an earlier delete were not read, and the next start tries again: TypeError.", host.log.lines.join("\n"));
    Assert.areEqual(deleted.id, KeptSessionsTests.foldersOf(host, "chats").join());
  }

  @TestMethod
  public async stopsTheSweepOnceItsSignalAbortsAndLogsAFolderWhoseChatCantBeReadWithoutRejecting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    for (const chat of [await host.chats.createAsync(new ChatCreateParams(null, null)),
      await host.chats.createAsync(new ChatCreateParams(null, null))])
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
    const [first] = await host.context.owedRemovals.listAsync(OwedRemovalKind.ChatFolder);
    const stop = new AbortController();
    host.chats.findAsync = (): Promise<null> => {
      stop.abort();
      return Promise.reject(new TypeError("closed"));
    };

    await host.engine.sweepFoldersAsync(stop.signal);

    Assert.areEqual(Resources.formatChatFolderKept(first ?? "", "TypeError"), host.log.lines.join("\n"));
    Assert.areEqual(0, host.checkpoints.deletes.length);
    Assert.areEqual(2, KeptSessionsTests.foldersOf(host, "chats").length);
  }

  @TestMethod
  public async endsTheCheckpointDeleteOfTheFolderItIsReleasingOnceItsSignalAbortsAndKeepsTheFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    for (const chat of [await host.chats.createAsync(new ChatCreateParams(null, null)),
      await host.chats.createAsync(new ChatCreateParams(null, null))])
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
    const [first] = await host.context.owedRemovals.listAsync(OwedRemovalKind.ChatFolder);
    const stop = new AbortController();
    const signals: (AbortSignal | undefined)[] = [];
    host.checkpoints.deleteFolderAsync = (_request: DeleteFolderRequest, signal?: AbortSignal): Promise<DeleteFolderResult> => {
      signals.push(signal);
      stop.abort();
      return Promise.reject(signal?.reason);
    };

    await host.engine.sweepFoldersAsync(stop.signal);

    Assert.areEqual("true", signals.map(t => String(t?.aborted === true && t.reason === stop.signal.reason)).join(","));
    Assert.areEqual(Resources.formatChatFolderKept(first ?? "", "AbortError"), host.log.lines.join("\n"));
    Assert.areEqual(2, KeptSessionsTests.foldersOf(host, "chats").length);
  }

  @TestMethod
  public async resetsAffectedMembershipsOnRewindRebindAndRejoin(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const member = new ChatMemberParams(chat.id, alice.id);
    const first = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice @Bob first", null, null, [], [alice.id, bob.id]));
    await host.engine.waitForIdle();
    const second = await host.engine.sendAsync(new MessageSendParams(chat.id, "Second", null, null, [], [], alice.id));
    await host.engine.waitForIdle();
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, second.sent.id, false));
    Assert.isNull((await host.chats.findMemberAsync(member))?.nativeSessionId);
    Assert.areEqual("session-2", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.nativeSessionId);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "After rewind", null, null, [], [], alice.id));
    await host.engine.waitForIdle();
    Assert.isNull(Listed.at(host.adapter.requests, 3).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 3).prompt.includes("User: @Alice @Bob first"));
    await host.chats.removeMemberAsync(member);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice rejoin", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    Assert.isNull(Listed.at(host.adapter.requests, 4).resumeNativeSessionId);
    const other = await host.createProviderAsync("fake", "Other");
    await host.teammates.updateAsync(new TeammateUpdateParams(alice.id, "Alice", null, other.id, Harness.Provider, null, null));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "New provider", null, null, [], [], alice.id));
    await host.engine.waitForIdle();
    Assert.isNull(Listed.at(host.adapter.requests, 5).resumeNativeSessionId);
    Assert.isTrue(Listed.at(host.adapter.requests, 5).prompt.includes("User: @Alice @Bob first"));
    await host.teammates.deleteAsync(new TeammateIdParams(alice.id));
    await host.engine.rewindAsync(new ChatRewindParams(chat.id, first.sent.id, false));
  }

  private static foldersOf(host: CoreHost, name: string): readonly string[] {
    const folder = join(host.directory.path, name);
    return existsSync(folder) ? readdirSync(folder).sort() : [];
  }

  private static scopeText(scope: ChatRewindScope): string {
    return `${scope.wholeFolderReason} ${scope.replies} ${scope.noRestoreReason}`;
  }

  private static deletedChats(host: CoreHost): readonly string[] {
    return host.listener.events.filter(t => t.name === EventName.ChatDeleted).map(t => ChatIdParams.fromJson(t.payload).chatId);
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

  private static async succeedAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static async paramsAsync(host: CoreHost, chatId: string, text: string): Promise<MessageSendParams> {
    return await host.askAsync(new MessageSendParams(chatId, text, null, null), new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
  }
}
