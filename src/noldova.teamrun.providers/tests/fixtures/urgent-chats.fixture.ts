/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";

import "@noldova/context.core";
import { ApprovalsService, AttachmentStore, BackgroundTasksService, ChatEngine, ChatsService, type DatabaseContext, EventHub, FolderCheckTimings, FolderProbe,
  type IProviderAdapter, MessagesService, OrganizationService, ProjectsService, ProviderKindRegistry, ProvidersService, Resources, TeammatesService, type TurnRequest } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type Chat, ChatCreateParams, DetailKind, type Message, MessageAuthor, MessageDelivery, MessageIdParams, MessageListParams, MessageSendParams,
  type MessageSendResult, type Project, ProjectOpenParams, ProviderCreateParams, RequestedSettings, SenderEnvironment, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { CleanUp } from "./clean-up.fixture.js";
import { CodexTestHost } from "./codex-test-host.fixture.js";
import { MigratedDatabase } from "./migrated-database.fixture.js";
import { OpenDatabaseCalls } from "./open-database-calls.fixture.js";
import { RecordingLog } from "./recording-log.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { Wait } from "./wait.fixture.js";

export class UrgentChats implements AsyncDisposable {
  private static readonly SENDER_TEXT: string = "hold the release";
  private readonly codex: CodexTestHost;
  private readonly data: TemporaryDirectory;
  private readonly context: DatabaseContext;
  private readonly calls: OpenDatabaseCalls;
  private readonly providers: ProvidersService;
  private readonly messages: MessagesService;
  private readonly engine: ChatEngine;
  private readonly requests: TurnRequest[];
  private readonly readerText: string;
  private readonly log: RecordingLog;
  private readonly projects: ProjectsService;
  private readonly chats: ChatsService;
  private readonly opened: Map<string, Chat> = new Map();
  private readonly settings: Map<string, RequestedSettings> = new Map();

  private constructor(codex: CodexTestHost, data: TemporaryDirectory, context: DatabaseContext, registry: ProviderKindRegistry, requests: TurnRequest[],
    readerText: string) {
    const events = new EventHub();
    this.codex = codex;
    this.data = data;
    this.context = context;
    this.calls = new OpenDatabaseCalls(context.database.connection);
    this.requests = requests;
    this.readerText = readerText;
    this.log = new RecordingLog();
    this.messages = new MessagesService(context);
    this.chats = new ChatsService(context);
    this.projects = new ProjectsService(context, this.chats, null, events, new FolderProbe(stat, new FolderCheckTimings(5_000, 5_000), new ManualTimer()), null);
    this.providers = new ProvidersService(context, registry, this.chats, events);
    this.engine = new ChatEngine(context, this.projects, this.chats, this.messages, new ApprovalsService(context), this.providers,
      new TeammatesService(context, this.providers, this.chats, new OrganizationService(context)), registry, events,
      new AttachmentStore(context.dataDirectory), undefined, this.log, undefined, new BackgroundTasksService(events));
  }

  public static async createAsync(reader: IProviderAdapter | null, readerBeginsFirst: boolean = false, readerText: string = "hold the build"): Promise<UrgentChats> {
    const codex = new CodexTestHost();
    const adapter = codex.createAdapter();
    const requests: TurnRequest[] = [];
    const runTurn = adapter.runTurn.bind(adapter);
    const readerBegun = Promise.withResolvers<void>();
    adapter.runTurn = async (request, listener, signal) => {
      if (UrgentChats.isSender(request) && readerBeginsFirst)
        await readerBegun.promise;
      requests.push(request);
      if (!UrgentChats.isSender(request))
        readerBegun.resolve();
      return await runTurn(request, listener, signal);
    };
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    if (!Object.isNull(reader))
      registry.register(reader);
    const data = new TemporaryDirectory();
    const made = new UrgentChats(codex, data, await Wait.namedAsync("Opening the database", () => MigratedDatabase.openAsync(data.path)), registry, requests, readerText);
    await made.stepAsync("opening the project and its chats", () => made.openAsync(adapter, reader ?? adapter));
    return made;
  }

  public async startAsync(): Promise<void> {
    await this.stepAsync("sending the first message to Other", () => this.writeAsync("Other", UrgentChats.SENDER_TEXT));
    await this.stepAsync("sending the first message to Home", () => this.writeAsync("Home", this.readerText));
    await this.untilAsync("both replies", async () => (await this.repliesAsync("Other")).concat(await this.repliesAsync("Home")).filter(t => t.details.length > 0).length === 2);
  }

  public sendUrgentAsync(text: string): Promise<MessageSendResult> {
    return this.sendFromOtherAsync(text, true);
  }

  public async sendSteeredAsync(text: string): Promise<MessageSendResult> {
    const sent = await this.sendFromOtherAsync(text, false);
    for (const reply of sent.replies)
      await this.stepAsync("steering the waiting message", () => this.engine.steerWaitingAsync(new MessageIdParams(reply.id)));
    return sent;
  }

  public async steerAsync(title: string, text: string): Promise<void> {
    await this.stepAsync(`steering ${title}`, async () => {
      await this.engine.addWaitingAsync(new WaitingMessageAddParams(await this.paramsOfAsync(title, text), MessageDelivery.Steer));
    });
  }

  public async endAsync(): Promise<void> {
    await this.steerAsync("Other", "That is all");
    await this.untilAsync("the sender's wake", async () => (await this.repliesAsync("Other")).length === 2);
    await this.untilAsync("the end of every reply", () => Promise.resolve(this.engine.activeRunCount === 0));
  }

  public async untilAsync(what: string, condition: () => Promise<boolean>): Promise<void> {
    try {
      await this.stepAsync(`waiting for ${what}`, () => this.codex.programs.untilAsync(condition, `${what} never came`));
    }
    catch (error) {
      const seen = (await this.listAsync("Other")).concat(await this.listAsync("Home")).map(t => JSON.stringify([t.author, t.status, t.details.map(u => u.text)]));
      throw new Error(`${what} never came: ${seen.join("|")}; the log: ${this.log.lines.join("|")}`, { cause: error });
    }
  }

  public async repliesAsync(title: string): Promise<readonly Message[]> {
    return (await this.listAsync(title)).filter(t => t.author === MessageAuthor.Provider);
  }

  public async codexInputsAsync(): Promise<string> {
    return (await this.repliesAsync("Home")).flatMap(t => t.details).filter(t => t.kind === DetailKind.Text).map(t => t.text).join("\n");
  }

  public attributed(sent: Message, text: string): string {
    return JSON.stringify(Resources.formatDefaultSenderPrefix(String(sent.sender?.name), "Other", this.chatOf("Other").id) + text).slice(1, -1);
  }

  public async toldAsync(): Promise<readonly string[]> {
    return (await this.listAsync("Other")).filter(t => t.sender?.chatId === this.chatOf("Home").id).map(t => t.details.map(u => u.text).join());
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.stepAsync("stopping Codex", () => this.codex[Symbol.asyncDispose]()),
      () => this.stepAsync("closing the database", () => this.context[Symbol.asyncDispose]()), () => this.data[Symbol.dispose]());
  }

  private async sendFromOtherAsync(text: string, isUrgent: boolean): Promise<MessageSendResult> {
    const message = isUrgent ? "the urgent message" : "the waiting message";
    const { chatId, requested, providerId } = await this.stepAsync(`reading the settings for ${message}`, () => this.paramsOfAsync("Home", text));
    const sender = this.requests.find(t => UrgentChats.isSender(t));
    if (Object.isUndefined(sender))
      throw new Error("The turn of Other hasn't begun.");
    return await this.stepAsync(`sending ${message}`, () => this.engine.sendAsync(new MessageSendParams(chatId, text, requested, providerId, [], [], null,
      SenderEnvironment.read(sender.environment), true, [], isUrgent)));
  }

  private static isSender(request: TurnRequest): boolean {
    return request.prompt.includes(UrgentChats.SENDER_TEXT);
  }

  private stepAsync<T>(step: string, work: () => Promise<T>): Promise<T> {
    return Wait.namedAsync(() => `${step}; ${this.calls.describe()}; running replies: ${String(this.engine.activeRunCount)}; the log: ${this.log.lines.join("|")}`, work);
  }

  private async openAsync(sender: IProviderAdapter, reader: IProviderAdapter): Promise<void> {
    const folder = this.codex.directory.resolve("project");
    mkdirSync(folder, { recursive: true });
    const project = await this.projects.openAsync(new ProjectOpenParams(folder));
    await this.openChatAsync(project, "Other", sender, sender.modes.find(t => t.unrestricted)?.id ?? null);
    await this.openChatAsync(project, "Home", reader, null);
  }

  private async openChatAsync(project: Project, title: string, adapter: IProviderAdapter, mode: string | null): Promise<void> {
    const kind = adapter.descriptor.id;
    this.opened.set(title, await this.chats.createAsync(new ChatCreateParams(project.id, title)));
    this.settings.set(title, new RequestedSettings(kind, null, null, null, mode));
    if ((await this.providers.listAsync()).every(t => t.kind !== kind))
      await this.providers.createAsync(new ProviderCreateParams(kind, kind, this.codex.directory.resolve(`profile-${kind}`)));
  }

  private async writeAsync(title: string, text: string): Promise<void> {
    await this.engine.sendAsync(await this.paramsOfAsync(title, text));
  }

  private async paramsOfAsync(title: string, text: string): Promise<MessageSendParams> {
    const settings = this.settings.get(title) ?? null;
    return new MessageSendParams(this.chatOf(title).id, text, settings, (await this.providers.listAsync()).find(t => t.kind === settings?.kind)?.id ?? null);
  }

  private chatOf(title: string): Chat {
    const chat = this.opened.get(title);
    if (Object.isUndefined(chat))
      throw new Error(`No chat is called ${title}.`);
    return chat;
  }

  private listAsync(title: string): Promise<readonly Message[]> {
    return this.stepAsync(`reading the messages of ${title}`, () => this.messages.listAsync(new MessageListParams(this.chatOf(title).id, null)));
  }
}
