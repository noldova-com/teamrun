/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { Writable } from "node:stream";

import type { JsonValue } from "@noldova/context.json";
import { type DataDirectory, ModuleDatabase, OwnershipLock } from "@noldova/desktop.runtime";
import { AttachmentStore, ChatsService, DatabaseContext, DraftsService, FolderCheckTimings, FolderProbe, Guid, MessagesService, NodeTimer, ProjectsService }
  from "@noldova/teamrun.core";
import { DataSource, DbContextOptionsBuilder } from "@noldova/context.data";
import {
  ChatCreateParams,
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageSender,
  MessageSendResult,
  MessageStatus,
  ObservedSettings,
  type Project,
  ProjectIdParams,
  ProjectOpenParams,
  Provenance,
  RequestedSettings,
  TeammateMention
} from "@noldova/teamrun.protocol";

import { StressChatScenario } from "../../models/stress-chat/stress-chat-scenario.js";
import { RuntimePartException } from "../../exceptions/runtime-part.exception.js";
import { Resources } from "../../resources.js";
import { HostedMigrations } from "../hosted-migrations.js";
import { ModuleDatabaseProvider } from "../module-database-provider.js";
import { StressChatProject } from "./stress-chat-project.js";
import { StressChatResources } from "./stress-chat-resources.js";

class SampleChat {
  public readonly id: string;
  public readonly title: string;
  private readonly messages: Message[] = [];
  private moment: number;

  public constructor(id: string, title: string, start: number) {
    this.id = id;
    this.title = title;
    this.moment = start;
  }

  public get all(): readonly Message[] {
    return this.messages;
  }

  public ask(text: string, sender: MessageSender | null = null, payload: JsonValue = null, mentions: readonly TeammateMention[] = []): Message {
    this.moment += 60_000;
    const at = new Date(this.moment).toISOString();
    const message = new Message(Guid.createVersion7(this.moment).toString(), this.id, this.messages.length, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, payload, at)], null, at, null, at, [], null, null, mentions, sender);
    this.messages.push(message);
    return message;
  }

  public reply(to: Message, details: readonly [DetailKind, string, JsonValue][], status: MessageStatus = MessageStatus.Completed, seconds: number = 40): Message {
    this.moment += 5_000;
    const started = this.moment;
    const running = status === MessageStatus.Running;
    const work = running ? Date.now() - started : seconds * 1000;
    const at = new Date(started).toISOString();
    const shown = details.map(([kind, text, payload], index) =>
      new MessageDetail(index, kind, text, payload, new Date(started + Math.floor(work * (index + 1) / (details.length + 1))).toISOString()));
    const provenance = new Provenance(running ? OwnerSampleSeeder.runningProviderId : null, new RequestedSettings("claude", "opus", "medium"),
      new ObservedSettings("claude", "opus", "medium", null), null, false);
    const message = new Message(Guid.createVersion7(started).toString(), this.id, this.messages.length, MessageAuthor.Provider, to.id, status, shown, provenance,
      at, at, running ? null : new Date(started + work).toISOString());
    this.moment += running ? 0 : work;
    this.messages.push(message);
    return message;
  }

  public scenario(name: string, turn: number, root: string): [DetailKind, string, JsonValue][] {
    const found = StressChatScenario.all.find(t => t.name === name);
    if (Object.isUndefined(found))
      throw new RuntimePartException(`No sample named ${name}.`);
    return found.detailsOf(turn, root).map(t => [t.kind, t.text, t.payload]);
  }
}

export class OwnerSampleSeeder {
  public static readonly runningProviderId: string = "owner-sample-running";
  public static readonly projectFolderName: string = "owner-samples";

  private readonly directory: DataDirectory;
  private readonly output: Writable;

  public constructor(directory: DataDirectory, output: Writable) {
    this.directory = directory;
    this.output = output;
  }

  public async seedAsync(): Promise<Project> {
    if (OwnershipLock.isOwned(this.directory))
      throw new RuntimePartException(StressChatResources.formatOwned(this.directory.root));

    const resources = new AsyncDisposableStack();
    try {
      resources.use(OwnershipLock.acquire(this.directory));
      const database = resources.use(await ModuleDatabase.openAsync(this.directory, StressChatResources.moduleId, HostedMigrations.all, new Date(), this.output));
      const folder = this.directory.locateModuleFolder(StressChatResources.moduleId);
      const options = new DbContextOptionsBuilder().use(new ModuleDatabaseProvider(database), new DataSource(Resources.dataSourceName, folder));
      return await this.writeAsync(resources.use(DatabaseContext.attach(options, folder)), folder);
    }
    finally {
      await resources.disposeAsync();
    }
  }

  private async writeAsync(context: DatabaseContext, folder: string): Promise<Project> {
    const attachments = new AttachmentStore(folder);
    const drafts = new DraftsService(context, attachments, this.output);
    const chats = new ChatsService(context, drafts);
    const projects = new ProjectsService(context, chats, drafts, null, new FolderProbe(stat, FolderCheckTimings.createDefault(), new NodeTimer()), this.output);
    const messages = new MessagesService(context);
    const root = join(folder, OwnerSampleSeeder.projectFolderName);
    const replaced = (await projects.listProjectsAsync()).filter(t => t.rootPath === root);
    new StressChatProject(root).write();
    return await context.database.connection.runInTransactionAsync(async transaction => {
      for (const old of replaced)
        await projects.forgetAsync(new ProjectIdParams(old.id), transaction);
      const opened = await projects.openAsync(new ProjectOpenParams(root), transaction);
      const titles = ["Operations", "Running: a command", "Running: writing", "Done replies", "To, Reply to and From in a row", "Long replies, code and cards"];
      const ids: string[] = [];
      for (const title of titles)
        ids.push((await chats.createAsync(new ChatCreateParams(opened.id, title), transaction)).id);
      for (const sample of OwnerSampleSeeder.compose(ids, titles, root))
        for (const message of sample.all)
          await messages.insertAsync(message, transaction);
      return opened;
    });
  }

  private static compose(ids: readonly string[], titles: readonly string[], root: string): readonly SampleChat[] {
    const start = Date.now() - 3 * 60 * 60 * 1000;
    const [operations, command, writing, done, lines, long] = ids.map((t, index) => new SampleChat(t, String(titles[index]), start + index * 600_000));
    if (Object.isUndefined(operations) || Object.isUndefined(command) || Object.isUndefined(writing) || Object.isUndefined(done) || Object.isUndefined(lines)
      || Object.isUndefined(long))
      throw new RuntimePartException("The sample chats weren't created.");

    const asked = operations.ask("@Bob @Carol how is the export going?");
    operations.reply(asked, [[DetailKind.Text, "Nearly done: only the Windows path quirks are left, about half a day.", null]]);

    const build = command.ask("Run the full test suite and tell me what fails.");
    command.reply(build, [
      [DetailKind.Text, "I'll look at what changed first, then run the whole suite.", null],
      [DetailKind.Command, "src/app.ts\nsrc/export/parser.ts\nsrc/export/writer.ts", { tool: "Bash", toolUseId: "sample-ls", input: { command: "git diff --name-only main" } }],
      [DetailKind.Note, "Exit code 0", { toolUseId: "sample-ls", isError: false }],
      [DetailKind.Text, "Three files changed. Running the suite now; it takes a few minutes.", null],
      [DetailKind.Command, "", { tool: "Bash", toolUseId: "sample-test", input: { command: "npm test" }, movable: true }]
    ], MessageStatus.Running);

    const write = writing.ask("Write the release notes for 0.0.25 from the merged PRs.");
    writing.reply(write, [
      [DetailKind.Reasoning, "The merged PRs since 0.0.24 are about the chat view, the kit and the instructions page.", null],
      [DetailKind.Text, "## TeamRun 0.0.25\n\n### Chat\n\n- A reply from another chat now shows as a folded **From** line, opening to its text.\n- A finished reply keeps its", null]
    ], MessageStatus.Running);

    const short = done.ask("What's the default branch here?");
    done.reply(short, [[DetailKind.Text, "It's `main`.", null]], MessageStatus.Completed, 3);
    const steps = done.ask("Look into why the export is slow and fix it.");
    done.reply(steps, done.scenario(StressChatResources.stepsScenario, 1, root), MessageStatus.Completed, 47);
    const ran = done.ask("Run the linter.");
    done.reply(ran, done.scenario(StressChatResources.commandScenario, 2, root), MessageStatus.Completed, 62);
    const diff = done.ask("Apply the parser change we talked about.");
    done.reply(diff, done.scenario(StressChatResources.diffScenario, 3, root), MessageStatus.Completed, 38);
    const later = done.ask("Thanks. Anything else before I merge?");
    done.reply(later, [[DetailKind.Text, "Nothing else: the tests pass and the branch is up to date with main.", null]], MessageStatus.Completed, 4);

    const request = lines.ask("Ask Operations how the export is going, and answer Codex.");
    const sent = new Message("sample-sent", operations.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, new Date(start).toISOString(), null,
      new Date(start).toISOString(), [], null, null, [new TeammateMention("bob", "Bob"), new TeammateMention("carol", "Carol")]);
    const relay = lines.reply(request, [
      [DetailKind.Command, "## main...origin/main", { tool: "Bash", toolUseId: "sample-status", input: { command: "git status -sb" } }],
      [DetailKind.Note, "Exit code 0", { toolUseId: "sample-status", isError: false }],
      [DetailKind.Command, "a1b2c3d Fix the parser's row types\n9f8e7d6 Read each file once", { tool: "Bash", toolUseId: "sample-log",
        input: { command: "git log --oneline -2" } }],
      [DetailKind.Note, "Exit code 0", { toolUseId: "sample-log", isError: false }],
      [DetailKind.Note, "mcp__teamrun__teamrun_send_message", { tool: "mcp__teamrun__teamrun_send_message", toolUseId: "sample-send",
        servedTool: "teamrun_send_message", servedInput: { chat_id: operations.id, text: "@Bob @Carol how is the export going?" } }],
      [DetailKind.Note, JSON.stringify(new MessageSendResult(sent, []).toJson()), { toolUseId: "sample-send", isError: false }],
      [DetailKind.Text, "The branch is clean; I asked Bob and Carol in Operations and will report back.",
        { replyTo: new MessageSender(long.id, null, "Codex").toJson() }]
    ]);
    const report = "Status for the export work, as of this morning.\n\n- The parser reads every row type now, and the tests cover each of them.\n"
      + "- The two slow paths are gone: one read per file, and one write per batch.\n- Left: the Windows path quirks, about half a day.";
    const wake = lines.ask("The work you sent to chat \"Operations\" has ended.", new MessageSender(operations.id, null, "Bob"), {
      source: "chatWake", wakeId: "sample-wake", wakeSourceMessageId: relay.id, wakeChatId: operations.id,
      wakeReplies: [{ name: "Bob", status: MessageStatus.Completed, text: report },
        { name: "Carol", status: MessageStatus.Completed, text: "The Windows runs pass on my side; the PR can go once Bob's half day is done." }]
    });
    lines.reply(wake, [[DetailKind.Text, "Bob and Carol say the export is nearly done: only the Windows path quirks are left, about half a day.", null]],
      MessageStatus.Completed, 6);
    const started = lines.ask("Heads-up: the export's Windows fix is merged, so the release can go out today.", new MessageSender(operations.id, null, "Dana"));
    lines.reply(started, [[DetailKind.Text, "Thanks, Dana. I'll start the release once the main build passes.", null]], MessageStatus.Completed, 4);

    for (const [index, name] of [StressChatResources.longProseScenario, StressChatResources.tablesScenario, StressChatResources.typeScriptScenario,
      StressChatResources.tallCodeScenario, StressChatResources.editScenario, StressChatResources.fileOperationsScenario, StressChatResources.showcaseScenario].entries()) {
      const ask = long.ask(`Show me: ${name}.`);
      long.reply(ask, long.scenario(name, index + 1, root), MessageStatus.Completed, 30);
    }
    return [operations, command, writing, done, lines, long];
  }
}
