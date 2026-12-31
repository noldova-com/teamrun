/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, statfsSync, writeFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { Writable } from "node:stream";

import { type DataDirectory, ModuleDatabase, OwnershipLock } from "@noldova/desktop.runtime";
import { ApprovalsService, AttachmentStore, ChatsService, DatabaseContext, DraftsService, FolderCheckTimings, FolderProbe, MessagesService, NodeTimer, ProjectsService,
  Resources as CoreResources, StoredValues }
  from "@noldova/teamrun.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, BackgroundTask, BackgroundTaskStatus, ChatCreateParams, type Message, ProjectOpenParams }
  from "@noldova/teamrun.protocol";

import { RuntimePartException } from "../../exceptions/runtime-part.exception.js";
import type { LargeChatShape } from "../../models/large-database/large-chat-shape.js";
import { TemplateChat } from "../../models/large-database/template-chat.js";
import { Resources } from "../../resources.js";
import { HostedMigrations } from "../hosted-migrations.js";
import { ModuleDatabaseProvider } from "../module-database-provider.js";
import { StressChatProject } from "../stress-chat/stress-chat-project.js";
import { StressChatResources } from "../stress-chat/stress-chat-resources.js";
import { ChatCopier } from "./chat-copier.js";
import { LargeChatComposer } from "./large-chat-composer.js";
import { LargeDatabasePages } from "./large-database-pages.js";
import { LargeDatabaseResources } from "./large-database-resources.js";

export class LargeDatabaseSeeder {
  private readonly directory: DataDirectory;
  private readonly output: Writable;
  private readonly shapes: readonly LargeChatShape[];

  public constructor(directory: DataDirectory, output: Writable, shapes: readonly LargeChatShape[] = LargeDatabaseResources.shapes) {
    this.directory = directory;
    this.output = output;
    this.shapes = shapes;
  }

  public async seedAsync(bytes: number): Promise<void> {
    if (OwnershipLock.isOwned(this.directory))
      throw new RuntimePartException(StressChatResources.formatOwned(this.directory.root));
    const file = this.directory.locateModuleDatabase(LargeDatabaseResources.moduleId);
    if (existsSync(file))
      throw new RuntimePartException(LargeDatabaseResources.formatExisting(file));
    const started = Date.now();
    const folder = this.directory.locateModuleFolder(LargeDatabaseResources.moduleId);
    mkdirSync(folder, { recursive: true });
    LargeDatabaseSeeder.requireRoom(folder, Math.max(bytes, LargeDatabaseResources.templateBytesOf(this.shapes)) * LargeDatabaseResources.roomFactor);

    const resources = new AsyncDisposableStack();
    try {
      resources.use(OwnershipLock.acquire(this.directory));
      const database = resources.use(await ModuleDatabase.openAsync(this.directory, LargeDatabaseResources.moduleId, HostedMigrations.all, new Date(), this.output));
      const options = new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource(Resources.dataSourceName, folder));
      const context = resources.use(DatabaseContext.attach(options, folder, null, new NodeTimer(), new StoredValues(Number.POSITIVE_INFINITY)));
      const day = new Date().toISOString().slice(0, LargeDatabaseResources.dayLength);
      const copier = new ChatCopier(database, day);
      const templates = await this.writeTemplatesAsync(context, folder, day, copier);
      await context.messageShortening.whenEndedAsync();
      this.copyUntil(bytes, templates, copier, started);
      database.run(CoreResources.oweCompaction);
      this.output.write(LargeDatabaseResources.formatSeeded(file, copier.size, templates.length + copier.copies, Date.now() - started));
    }
    finally {
      await resources.disposeAsync();
    }
  }

  private copyUntil(bytes: number, templates: readonly TemplateChat[], copier: ChatCopier, started: number): void {
    const step = bytes / LargeDatabaseResources.progressSteps;
    let next = step;
    for (let round = 1; copier.size < bytes; round++) {
      copier.copyRound(round, templates);
      if (copier.size < next)
        continue;
      this.output.write(LargeDatabaseResources.formatProgress(copier.size, Date.now() - started));
      next = copier.size + step;
    }
  }

  private async writeTemplatesAsync(context: DatabaseContext, folder: string, day: string, copier: ChatCopier): Promise<readonly TemplateChat[]> {
    const attachments = new AttachmentStore(folder);
    const drafts = new DraftsService(context, attachments, this.output);
    const chats = new ChatsService(context, drafts);
    const projects = new ProjectsService(context, chats, drafts, null, new FolderProbe(stat, FolderCheckTimings.createDefault(), new NodeTimer()), this.output);
    const pages = new LargeDatabasePages(context, folder, chats, this.output);
    const templates: TemplateChat[] = [];
    for (const shape of this.shapes)
      for (let index = 0; index < shape.chats; index++) {
        const root = join(folder, LargeDatabaseResources.formatProjectFolder(templates.length % LargeDatabaseResources.projects));
        const saved = attachments.save(new StressChatProject(root).write());
        writeFileSync(join(root, LargeDatabaseResources.pageFileName), LargeDatabaseResources.formatPage());
        const project = await projects.openAsync(new ProjectOpenParams(root));
        const earlier = copier.lastRows();
        const chat = await chats.createAsync(new ChatCreateParams(project.id, LargeDatabaseResources.formatTitle(shape.pairs, String.empty).trim()));
        const mark = chat.id.slice(-LargeDatabaseResources.markLength);
        await LargeDatabaseSeeder.writeMessagesAsync(context, new LargeChatComposer(chat.id, mark, root, saved).compose(shape.pairs, day), mark);
        const pageId = await pages.showAsync(chat.id, root);
        templates.push(new TemplateChat(shape.interval, mark, pageId.slice(-LargeDatabaseResources.markLength), copier.rangesSince(earlier)));
      }
    return templates;
  }

  private static async writeMessagesAsync(context: DatabaseContext, written: Iterable<Message>, mark: string): Promise<void> {
    const messages = new MessagesService(context);
    const approvals = new ApprovalsService(context);
    const options = [new ApprovalOption(LargeDatabaseResources.allowedDecision, LargeDatabaseResources.allowedLabel, ApprovalOutcome.Approved, ApprovalScope.Once)];
    await context.database.connection.runInTransactionAsync(async transaction => {
      for (const message of written) {
        await messages.insertAsync(message, transaction);
        if (message.sequence % (LargeDatabaseResources.approvalInterval * 2) === 1)
          await approvals.insertAsync(new Approval(LargeDatabaseResources.formatApprovalId(message.sequence, mark), message.id, ApprovalKind.Command,
            LargeDatabaseResources.commandTool, LargeDatabaseResources.command, null, options, ApprovalStatus.Approved, LargeDatabaseResources.allowedDecision,
            message.createdAt, message.createdAt), transaction);
        if (message.sequence % (LargeDatabaseResources.taskInterval * 2) === 1)
          await LargeDatabaseSeeder.writeTaskAsync(message, mark, transaction);
      }
    });
  }

  private static async writeTaskAsync(message: Message, mark: string, transaction: SqlTransaction): Promise<void> {
    const task = new BackgroundTask(LargeDatabaseResources.formatTaskId(message.sequence, mark), message.chatId, message.id, LargeDatabaseResources.taskKind,
      LargeDatabaseResources.command, BackgroundTaskStatus.Completed, 0, message.createdAt, message.createdAt, LargeDatabaseResources.formatCommandOutput(message.sequence, 0));
    const wakeId = LargeDatabaseResources.formatWakeId(message.sequence, mark);
    await transaction.executeAsync(new SqlQuery(CoreResources.saveBackgroundTask, [task.id, task.chatId, JSON.stringify(task.withoutOutput().toJson()), task.output]));
    await transaction.executeAsync(new SqlQuery(CoreResources.insertChatWake, [wakeId, message.chatId, LargeDatabaseResources.wakeState,
      LargeDatabaseResources.formatWake(wakeId, message.chatId, message.id, task.id, message.createdAt), message.createdAt]));
  }

  private static requireRoom(folder: string, needed: number): void {
    const space = statfsSync(folder);
    const free = space.bavail * space.bsize;
    if (free < needed)
      throw new RuntimePartException(LargeDatabaseResources.formatNoRoom(needed, free));
  }
}
