/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert } from "@noldova/context.testing";
import { AutomationSend, CheckerReach, Resources, TurnDetail } from "@noldova/teamrun.core";
import {
  type Chat, ChatIdParams, ChatMemberParams, CheckCandidate, DetailKind, EventName, Harness, type Message, MessageAuthor, MessageIdParams,
  MessageListParams, MessageSendParams, SenderAutomation, type Teammate, TeammateCreateParams, type WorkCheck, WorkCheckAcceptParams, type WorkCheckChanges,
  type WorkCheckOptions,
  WorkCheckSendBackParams, type WorkChecksPayload, WorkCheckStartParams
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "./change-signal.fixture.js";
import { CoreHost } from "./core-host.fixture.js";
import { FakeProviderAdapter } from "./fake-provider-adapter.fixture.js";

export class CheckedChat {
  public static readonly fault: JsonValue = { file: "src/cart.ts", line: 2, fault: "It loses the last item." };
  public readonly host: CoreHost;
  public readonly folder: string;
  public readonly chat: Chat;
  public readonly author: Teammate;
  public readonly checker: Teammate;
  public readonly other: FakeProviderAdapter;
  public readonly steps: string[] = [];
  public waits: number = 0;

  private constructor(host: CoreHost, folder: string, chat: Chat, author: Teammate, checker: Teammate, other: FakeProviderAdapter) {
    this.host = host;
    this.folder = folder;
    this.chat = chat;
    this.author = author;
    this.checker = checker;
    this.other = other;
    const delayAsync = host.timer.delayAsync.bind(host.timer);
    host.timer.delayAsync = (milliseconds, signal) => milliseconds === Resources.workCheckWait ? this.waitAsync(signal) : delayAsync(milliseconds, signal);
    host.events.subscribe({
      onEvent: event => {
        if (event.name === EventName.WorkChecksChanged)
          ChangeSignal.notify();
      }
    });
  }

  public static async createAsync(host: CoreHost): Promise<CheckedChat> {
    host.adapter.modeIds = ["edit"];
    const other = new FakeProviderAdapter("other");
    other.modeIds = ["edit", "read"];
    other.readOnlyModes = ["read"];
    other.explorerMode = "read";
    other.checksWith(CheckerReach.Folder);
    host.registry.register(other);
    const project = await host.openProjectAsync();
    const author = await CheckedChat.addAsync(host, "Ada", "fake");
    const chat = await host.createChatAsync(project);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, author.id));
    return new CheckedChat(host, project.rootPath, chat, author, await CheckedChat.addAsync(host, "Bob", "other"), other);
  }

  private async waitAsync(signal: AbortSignal): Promise<void> {
    this.waits++;
    ChangeSignal.notify();
    await setImmediate(undefined, { signal });
  }

  private static async addAsync(host: CoreHost, name: string, kind: string): Promise<Teammate> {
    const provider = await host.createProviderAsync(kind, name);
    return host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
  }

  public answer(...answers: readonly (readonly JsonValue[])[]): void {
    this.other.turnTexts = answers.map(faults => [CheckedChat.answerOf(faults)]);
  }

  public static answerOf(faults: readonly JsonValue[], unsure: readonly string[] = []): string {
    return `\`\`\`json\n${JSON.stringify({ what: "The cart keeps its items.", why: "You asked for it.", faults: [...faults], unsure: [...unsure] })}\n\`\`\``;
  }

  public edit(files: Readonly<Record<string, string>>, links: Readonly<Record<string, string>> = {}): void {
    const changes = [...Object.keys(files), ...Object.keys(links)].map(t => ({ path: t, kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n" }));
    this.host.adapter.steps = [
      () => {
        this.write(files);
        for (const [name, target] of Object.entries(links))
          symlinkSync(join(this.folder, target), join(this.folder, name), "junction");
      }, new TurnDetail(DetailKind.FileChange, "changes", { changes, status: "completed" }, null)
    ];
  }

  public write(files: Readonly<Record<string, string>>): void {
    for (const [name, content] of Object.entries(files)) {
      const path = join(this.folder, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }

  public async replyAsync(files: Readonly<Record<string, string>> = { "src/cart.ts": "one\ntwo\n" },
    links: Readonly<Record<string, string>> = {}): Promise<Message> {
    this.edit(files, links);
    const sent = await this.host.engine.sendAsync(new MessageSendParams(this.chat.id, "Keep the items.", null, null, [], [], this.author.id));
    await this.host.engine.waitForIdle();
    return this.repliedAsync(sent.replies[0]?.id);
  }

  public async replyOutsideAsync(): Promise<Message> {
    this.edit({ "src/cart.ts": "one\ntwo\n" });
    await this.host.engine.sendOutsideAsync(this.author.id, "Keep the items.", "Codex", this.chat.id);
    return this.lastReplyAsync();
  }

  public async replyAutomationAsync(mode: string): Promise<Message> {
    this.edit({ "src/cart.ts": "one\ntwo\n" });
    const { kind, id, level } = await this.host.engine.automationModeAsync(this.author.id, this.chat.id, mode);
    await this.host.engine.sendAutomationAsync(new AutomationSend(this.chat.id, this.author.id, "Keep the items.", "Morning check",
      new SenderAutomation("automation-1", kind, id, level), false), new AbortController().signal, () => Promise.resolve());
    return this.lastReplyAsync();
  }

  private async lastReplyAsync(): Promise<Message> {
    await this.host.engine.waitForIdle();
    return this.repliedAsync((await this.host.messages.listAsync(new MessageListParams(this.chat.id, null))).at(-1)?.id);
  }

  private async repliedAsync(id: string | undefined): Promise<Message> {
    const reply = await this.host.messages.findAsync(id ?? String.empty);
    Assert.isNotNull(reply);
    this.host.adapter.steps = [];
    return reply;
  }

  public async startAsync(reply: Message, runsCommands: boolean = false): Promise<WorkCheck> {
    return this.host.engine.startWorkCheckAsync(await this.startOfAsync(reply, runsCommands));
  }

  public async startOfAsync(reply: Message, runsCommands: boolean = false, key: string | null = null): Promise<WorkCheckStartParams> {
    const { candidates, commandsKey } = await this.readAsync(reply);
    const shown = candidates.find(t => t.teammateId === this.checker.id);
    const checker = shown ?? new CheckCandidate(this.checker.id, this.checker.name, this.other.descriptor.displayName, false, this.checker.providerId, null);
    return new WorkCheckStartParams(reply.id, checker, runsCommands, key ?? commandsKey);
  }

  public async acceptAsync(reply: Message, seenKey?: string): Promise<WorkCheckChanges | null> {
    return this.host.engine.acceptWorkCheckAsync(new WorkCheckAcceptParams(reply.id, (await this.checkOfAsync(reply)).at, seenKey));
  }

  public async sendBackAsync(reply: Message, text: string = "Please finish it."): Promise<void> {
    await this.host.engine.sendWorkBackAsync(new WorkCheckSendBackParams(reply.id, (await this.checkOfAsync(reply)).at, text));
  }

  public readAsync(reply: Message): Promise<WorkCheckOptions> {
    return this.host.engine.readWorkCheckAsync(new MessageIdParams(reply.id));
  }

  public changesAsync(reply: Message): Promise<WorkCheckChanges> {
    return this.host.engine.readWorkCheckChangesAsync(new MessageIdParams(reply.id));
  }

  public listAsync(): Promise<WorkChecksPayload> {
    return this.host.engine.listWorkChecksAsync(new ChatIdParams(this.chat.id));
  }

  public async checkOfAsync(reply: Message): Promise<WorkCheck> {
    const check = (await this.listAsync()).checks.find(t => t.messageId === reply.id);
    Assert.isDefined(check);
    return check;
  }

  public async endedAsync(reply: Message): Promise<WorkCheck> {
    await this.untilAsync("The check's end", async () => !(await this.checkOfAsync(reply)).isRunning);
    return this.checkOfAsync(reply);
  }

  public async checkAsync(reply: Message, runsCommands: boolean = false): Promise<WorkCheck> {
    await this.startAsync(reply, runsCommands);
    return this.endedAsync(reply);
  }

  public untilAsync(what: string, condition: () => boolean | Promise<boolean>): Promise<void> {
    return this.host.until(what, condition);
  }

  public async messagesAsync(): Promise<readonly Message[]> {
    return (await this.host.messages.listAsync(new MessageListParams(this.chat.id, null))).filter(t => t.author === MessageAuthor.User);
  }

  public static textOf(message: Message | undefined): string {
    return message?.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("\n") ?? String.empty;
  }
}
