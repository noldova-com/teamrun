/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import { DataDirectory, ModuleDatabase, OwnershipLock } from "@noldova/desktop.runtime";
import { AttachmentStore, ChatsService, DatabaseContext, DraftsService, FolderCheckTimings, FolderProbe, MessagesService, NodeTimer, ProjectsService, StoredValues } from "@noldova/teamrun.core";
import { ChatCreateParams, ProjectOpenParams } from "@noldova/teamrun.protocol";
import { HostedMigrations, ModuleDatabaseProvider } from "@noldova/teamrun.runtime";
import { LargeChatShape, LargeDatabaseSeeder, StressChatProject } from "@noldova/teamrun.runtime/development";

import { OpeningChat } from "./opening-chat.ts";
import { OpeningMessages } from "./opening-messages.ts";

export class OpeningSeed {
  private static readonly USAGE: string = "Usage: node scripts/profile/opening-seed.ts <data folder> [--update]\n";
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly MODULE: string = "teamrun";
  private static readonly PROJECT_FOLDER: string = "opening-project";
  private static readonly SURROUNDING: readonly LargeChatShape[] = [new LargeChatShape(10, 20, 1), new LargeChatShape(5, 250, 1)];
  private static readonly SURROUNDING_BYTES: number = 800_000_000;
  private static readonly UPDATE_BYTES: number = 4_800_000_000;
  private static readonly DAY: number = 86_400_000;

  private readonly directory: DataDirectory;
  private readonly output: Writable;

  public constructor(data: string, output: Writable) {
    this.directory = new DataDirectory(data);
    this.output = output;
  }

  public static async runAsync(args: readonly string[], output: Writable): Promise<number> {
    const [data, option, ...rest] = args;
    if (Object.isUndefined(data) || rest.length > 0 || !path.isAbsolute(data) || (!Object.isUndefined(option) && option !== "--update")) {
      output.write(OpeningSeed.USAGE);
      return OpeningSeed.USAGE_EXIT_CODE;
    }
    await new OpeningSeed(data, output).seedAsync(option === "--update");
    return 0;
  }

  public async seedAsync(update: boolean): Promise<void> {
    mkdirSync(this.directory.root, { recursive: true });
    if (update)
      await new LargeDatabaseSeeder(this.directory, this.output).seedAsync(OpeningSeed.UPDATE_BYTES);
    else
      await new LargeDatabaseSeeder(this.directory, this.output, OpeningSeed.SURROUNDING).seedAsync(OpeningSeed.SURROUNDING_BYTES);
    const folder = this.directory.locateModuleFolder(OpeningSeed.MODULE);
    const resources = new AsyncDisposableStack();
    try {
      resources.use(OwnershipLock.acquire(this.directory));
      const database = resources.use(await ModuleDatabase.openAsync(this.directory, OpeningSeed.MODULE, HostedMigrations.all, new Date(), this.output));
      const options = new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource(OpeningSeed.MODULE, folder));
      const context = resources.use(DatabaseContext.attach(options, folder, null, new NodeTimer(), new StoredValues()));
      await this.writeChatsAsync(context, folder, update);
    }
    finally {
      await resources.disposeAsync();
    }
  }

  private async writeChatsAsync(context: DatabaseContext, folder: string, update: boolean): Promise<void> {
    const root = path.join(folder, OpeningSeed.PROJECT_FOLDER);
    new StressChatProject(root).write();
    const drafts = new DraftsService(context, new AttachmentStore(folder), this.output);
    const chats = new ChatsService(context, drafts);
    const projects = new ProjectsService(context, chats, drafts, null, new FolderProbe(stat, FolderCheckTimings.createDefault(), new NodeTimer()), this.output);
    const project = await projects.openAsync(new ProjectOpenParams(root));
    for (const shape of update ? [OpeningChat.HEAVY] : OpeningChat.ALL) {
      const chat = await chats.createAsync(new ChatCreateParams(project.id, shape.title));
      const messages = new MessagesService(context);
      await context.database.connection.runInTransactionAsync(async transaction => {
        for (const message of new OpeningMessages(shape, chat.id).compose(Date.now() - OpeningSeed.DAY, update))
          await messages.insertAsync(message, transaction);
      });
      this.output.write(`Wrote the chat of ${shape.pairs * 2} messages.\n`);
    }
  }
}

if (import.meta.main)
  process.exitCode = await OpeningSeed.runAsync(process.argv.slice(2), process.stdout);
