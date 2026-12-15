/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApprovalsService, ChatsService, DatabaseContext, MessagesService, RunningReply } from "@noldova/teamrun.core";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  type Chat,
  ChatCreateParams,
  ChatRenameParams,
  Event,
  EventName,
  Message,
  MessageAuthor,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { HostedMigrations, type IReplyRuns, ModuleDatabaseProvider, ReplyWork, Resources, WaitingAnswers } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

class TwoRuns implements IReplyRuns {
  public readonly activeRunCount: number = 2;
  public readonly runningReplies: readonly RunningReply[] = [new RunningReply("m1", "Ada"), new RunningReply("m2", "Claude")];

  public onLastingWorkChanged(): () => void {
    return () => undefined;
  }

  public waitForIdle(): Promise<void> {
    return new Promise<void>(() => undefined);
  }
}

class WaitingScene implements AsyncDisposable {
  private static readonly TIME: string = "2026-12-14T08:00:00.000Z";

  public readonly context: RecordingPartContext;
  public readonly approvals: ApprovalsService;
  public readonly chats: ChatsService;
  public readonly messages: MessagesService;
  public readonly work: ReplyWork;
  public readonly answers: WaitingAnswers;
  private readonly directory: TemporaryDirectory = new TemporaryDirectory();
  private readonly database: MemoryModuleDatabase = new MemoryModuleDatabase(HostedMigrations.all);
  private readonly data: DatabaseContext;

  public constructor() {
    this.context = new RecordingPartContext(this.directory.path, this.database);
    this.data = DatabaseContext.attach(new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(this.database), new DataSource("waiting", this.directory.path)),
      this.directory.path);
    this.approvals = new ApprovalsService(this.data);
    this.chats = new ChatsService(this.data);
    this.messages = new MessagesService(this.data);
    this.work = new ReplyWork(this.context, new TwoRuns());
    this.answers = new WaitingAnswers(this.context, this.approvals, this.messages, this.chats, this.work);
  }

  public get titles(): string {
    return this.context.waiting.map(t => t.title).join("|");
  }

  public async replyAsync(id: string, title: string, teammate: string | null): Promise<Chat> {
    const chat = await this.chats.createAsync(new ChatCreateParams(null, title));
    const provenance = new Provenance("p1", new RequestedSettings("claude", null, null), new ObservedSettings(null, null, null, null), null, false, null);
    await this.messages.insertAsync(new Message(id, chat.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [], provenance, WaitingScene.TIME, WaitingScene.TIME, null, [],
      Object.isNull(teammate) ? null : `t-${id}`, teammate));
    return chat;
  }

  public approval(id: string, messageId: string, status: ApprovalStatus = ApprovalStatus.Pending): Approval {
    return new Approval(id, messageId, ApprovalKind.Command, "Command", "npm test", null, [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)],
      status, status === ApprovalStatus.Pending ? null : "allow", WaitingScene.TIME, status === ApprovalStatus.Pending ? null : WaitingScene.TIME);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.answers[Symbol.dispose]();
    this.work[Symbol.dispose]();
    await this.data[Symbol.asyncDispose]();
    this.database[Symbol.dispose]();
    this.directory[Symbol.dispose]();
  }
}

@TestClass
export class WaitingAnswersTests {
  @TestMethod
  public async listsEachWaitingReplyOnceWithTheCommandThatOpensItsChatAndLeavesItOutOfTheRunningCount(): Promise<void> {
    await using scene = new WaitingScene();
    const chat = await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", null);
    scene.work.onEvent();
    const countedBefore = scene.context.countedWork.length;

    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("a2", "m1"));
    await scene.answers.refresh();
    const first = scene.titles;
    const open = scene.context.waiting[0]?.open;
    const countedFirst = scene.context.countedWork.length;
    await scene.approvals.insertAsync(scene.approval("a3", "m2"));
    await scene.answers.refresh();
    const second = scene.titles;
    const countedSecond = scene.context.countedWork.length;
    await scene.approvals.updateAsync(scene.approval("a1", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();
    const stillAsked = scene.titles;
    await scene.approvals.updateAsync(scene.approval("a2", "m1", ApprovalStatus.Approved));
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", first);
    Assert.areEqual(`teamrun.openChat ${JSON.stringify({ chatId: chat.id })}`, `${open?.name.toString()} ${JSON.stringify(open?.commandArguments)}`);
    Assert.areEqual("Ada waits for you in Release notes|A teammate waits for you in Maps", second);
    Assert.areEqual(second, stillAsked);
    Assert.areEqual("A teammate waits for you in Maps", scene.titles);
    Assert.areEqual("2,1,0,1", [countedBefore, countedFirst, countedSecond, scene.context.countedWork.length].join());
    Assert.areEqual("Ada is replying.,Claude is replying.", [...scene.context.openWork].sort().join());
  }

  @TestMethod
  public async readsAgainAfterAnAnswerEventButNoOtherAndOnceMoreForAChangeSaidDuringARead(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    const list = scene.approvals.listPendingAllAsync.bind(scene.approvals);
    let reads = 0;
    scene.approvals.listPendingAllAsync = () => {
      reads++;
      return list();
    };

    scene.answers.onEvent(new Event(EventName.MessageCreated, null));
    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    const readsAfterOther = reads;
    scene.answers.onEvent(new Event(EventName.ApprovalCreated, null));
    const readsAfterAnswer = reads;
    await Promise.all([scene.answers.refresh(), scene.answers.refresh()]);

    Assert.areEqual("0,1,2", [readsAfterOther, readsAfterAnswer, reads].join());
  }

  @TestMethod
  public async showsAChatsNewNameOnceItIsRenamedAndKeepsTheOldestFirst(): Promise<void> {
    await using scene = new WaitingScene();
    const notes = await scene.replyAsync("m1", "Release notes", "Ada");
    const maps = await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.approvals.insertAsync(scene.approval("a2", "m2"));
    await scene.answers.refresh();
    const list = scene.approvals.listPendingAllAsync.bind(scene.approvals);
    let reads = 0;
    scene.approvals.listPendingAllAsync = () => {
      reads++;
      return list();
    };

    await scene.chats.renameAsync(new ChatRenameParams(notes.id, "Version 2"));
    scene.answers.onEvent(new Event(EventName.StateInvalidated, null));
    const readsAfterRename = reads;
    await scene.answers.refresh();
    const first = scene.titles;
    await scene.chats.renameAsync(new ChatRenameParams(maps.id, "Offline maps"));
    await scene.answers.refresh();

    Assert.areEqual(1, readsAfterRename);
    Assert.areEqual("Ada waits for you in Version 2|Bo waits for you in Maps", first);
    Assert.areEqual("Ada waits for you in Version 2|Bo waits for you in Offline maps", scene.titles);
  }

  @TestMethod
  public async listsNoReplyWhoseMessageOrChatIsGone(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", "Bo");
    const findMessage = scene.messages.findAsync.bind(scene.messages);
    scene.approvals.listPendingAllAsync = () => Promise.resolve([scene.approval("a1", "m1"), scene.approval("a2", "m2")]);
    scene.messages.findAsync = id => id === "m1" ? Promise.resolve(null) : findMessage(id);
    scene.chats.findAsync = () => Promise.resolve(null);

    await scene.answers.refresh();

    Assert.areEqual(0, scene.context.waiting.length);
  }

  @TestMethod
  public async logsAReadThatFailsAndKeepsTheList(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.answers.refresh();

    scene.approvals.listPendingAllAsync = () => Promise.reject(new Error("The database is closed."));
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", scene.titles);
    Assert.isTrue(scene.context.lines.includes(Resources.formatWaitingAnswersUnread("Error")), scene.context.lines.join("\n"));
  }

  @TestMethod
  public async emptiesTheListWhenDisposedAndListsNothingFromAReadUnderWay(): Promise<void> {
    await using scene = new WaitingScene();
    await scene.replyAsync("m1", "Release notes", "Ada");
    await scene.replyAsync("m2", "Maps", "Bo");
    await scene.approvals.insertAsync(scene.approval("a1", "m1"));
    await scene.answers.refresh();
    const listed = scene.titles;
    await scene.approvals.insertAsync(scene.approval("a2", "m2"));
    const find = scene.chats.findAsync.bind(scene.chats);
    scene.chats.findAsync = id => {
      scene.answers[Symbol.dispose]();
      return find(id);
    };

    await scene.answers.refresh();
    await scene.answers.refresh();

    Assert.areEqual("Ada waits for you in Release notes", listed);
    Assert.areEqual(0, scene.context.waiting.length);
  }
}
