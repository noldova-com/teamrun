/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import "@noldova/context.core";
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
  Message,
  MessageAuthor,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { HostedMigrations, type IReplyRuns, ModuleDatabaseProvider, ReplyWork, WaitingAnswers } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "./memory-module-database.fixture.js";
import { RecordingPartContext } from "./recording-part-context.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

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

export class WaitingScene implements AsyncDisposable {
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
