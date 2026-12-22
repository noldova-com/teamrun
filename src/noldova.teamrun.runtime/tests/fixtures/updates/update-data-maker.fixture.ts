/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";
import { AttachmentInput, ChatPosition, ComposerDefaultSaveParams, DefaultTeammate, DefaultTeammateSetParams, DraftSaveParams, Harness, MessageDelivery,
  MessageSendParams, ProjectsLayoutSaveParams, ReadingPositionSaveParams, RequestedSettings, SharedMcpServerDefinition, SharedMcpSetting, SharedMcpTransport,
  TeammateCreateParams, TeammateFallback, WaitingMessageAddParams } from "@noldova/teamrun.protocol";

import { CheckpointsModule } from "../checkpoints-module.fixture.js";
import type { RecordingPartContext } from "../recording-part-context.fixture.js";
import { SampleAdapter } from "./sample-adapter.fixture.js";
import { SampleContents } from "./sample-contents.fixture.js";
import type { SampleMethods } from "./sample-methods.fixture.js";
import { SampleRun } from "./sample-run.fixture.js";
import { SampleTurn } from "./sample-turn.fixture.js";

export class UpdateDataMaker {
  public static readonly contentsFile: string = "contents.json";
  public static readonly settings: JsonObject = {
    "teamrun.chainHopLimit": 7,
    "teamrun.chainTurnLimit": 80,
    "teamrun.claudeMemory": "Usual",
    "teamrun.emptyReplies": ["Nothing to add."],
    "teamrun.groupMinutes": 25,
    "teamrun.idleCompaction": false,
    "teamrun.imageOpenMode": "Tab",
    "teamrun.messageFooter": "Always",
    "teamrun.newTerminals": "Chat",
    "teamrun.openFailedSteps": true,
    "teamrun.organizationMessageFlow": false,
    "teamrun.otherChatFlags": 5,
    "teamrun.otherChatMessages": "Open",
    "teamrun.outsidePort": 47392,
    "teamrun.outsideSessions": false,
    "teamrun.preventSleep": false,
    "teamrun.replyStepLimit": 900,
    "teamrun.runOpensIn": "Panel",
    "teamrun.sendKey": "ModEnter",
    "teamrun.showLastTextOnly": true,
    "teamrun.showLiveStep": false,
    "teamrun.showTokenCounts": true,
    "teamrun.showWakeReason": true,
    "teamrun.titleModel": "claude/sample-large",
    "teamrun.whileReplying": "Queue"
  };

  private static readonly IMAGE: string =
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNQaDgARAwQCgAkDgWBfAdHdAAAAABJRU5ErkJggg==";

  private readonly root: string;
  private readonly claude: SampleAdapter;
  private readonly codex: SampleAdapter;
  private readonly context: RecordingPartContext;
  private readonly methods: SampleMethods;
  private readonly decided: JsonReader[] = [];

  private constructor(root: string, run: SampleRun) {
    this.root = root;
    this.claude = run.claude;
    this.codex = run.codex;
    this.context = run.context;
    this.methods = run.methods;
  }

  public static async makeAsync(root: string): Promise<JsonObject> {
    await using checkpoints = await CheckpointsModule.startAsync();
    await using run = await SampleRun.startAsync(root, checkpoints.services);
    const maker = new UpdateDataMaker(root, run);
    await maker.fillAsync();
    const contents: JsonObject = { root, settings: UpdateDataMaker.settingsOfVersion(), ...await new SampleContents(run.methods, maker.decided).readAsync() };
    writeFileSync(join(root, UpdateDataMaker.contentsFile), `${JSON.stringify(contents, null, 2)}\n`);
    return contents;
  }

  private static settingsOfVersion(): JsonObject {
    const file = join(dirname(fileURLToPath(import.meta.resolve("@noldova/teamrun/package.json"))), "settings.json");
    const declared = new Set(JsonReader.parse(readFileSync(file, "utf8"), file).readObjectArray("settings").map(t => t.readString("name")));
    return Object.fromEntries(Object.entries(UpdateDataMaker.settings).filter(([name]) => declared.has(name)));
  }

  private async fillAsync(): Promise<void> {
    const work = await this.createAsync("providerCreate", { kind: "claude", label: "Work", profileDir: join(this.root, "profiles", "work") });
    const spare = await this.createAsync("providerCreate", { kind: "codex", label: "Spare", profileDir: join(this.root, "profiles", "spare") });
    const fallback = new TeammateFallback(spare, SampleAdapter.model, SampleAdapter.effort);
    const alice = await this.createAsync("teammateCreate", new TeammateCreateParams("Alice", "Writes the website.", work, Harness.Provider,
      SampleAdapter.model, SampleAdapter.effort, null, null, null, [], true, [fallback]).toJson());
    const bob = await this.createAsync("teammateCreate",
      new TeammateCreateParams("Bob", "Reviews every change.", spare, Harness.Provider, null, null).toJson());
    const website = await this.openProjectAsync("website");
    const handbook = await this.openProjectAsync("handbook");
    const launch = await this.createAsync("chatCreate", { projectId: website, title: "Launch page" });
    const release = await this.createAsync("chatCreate", { projectId: handbook, title: "Release notes" });
    const ideas = await this.createAsync("chatCreate", { projectId: null, title: "Ideas" });
    for (const teammateId of [alice, bob])
      await this.methods.callAsync("chatAddMember", { chatId: launch, teammateId });
    await this.addServerAsync(work, bob);
    await this.talkAsync(launch, alice, work);
    await this.stopAsync(ideas, spare);
    await this.methods.callAsync("draftSave", new DraftSaveParams(ideas, "A page for the team",
      [new AttachmentInput("list.txt", "text/plain", Buffer.from("One\nTwo\n").toString("base64"), null)]).toJson());
    await this.arrangeAsync([launch, ideas], website, handbook, work);
    if (this.methods.has("organizationCreate"))
      await this.organizeAsync(alice, bob);
    await this.methods.callAsync("providerSetEnabled", { providerId: work, enabled: false });
    await this.waitAsync(release, spare);
  }

  private async openProjectAsync(name: string): Promise<string> {
    const rootPath = join(this.root, "projects", name);
    mkdirSync(rootPath, { recursive: true });
    writeFileSync(join(rootPath, "notes.md"), `# ${name}\n`);
    return this.createAsync("projectOpen", { rootPath });
  }

  private async addServerAsync(providerId: string, teammateId: string): Promise<void> {
    const definition = new SharedMcpServerDefinition("docs", SharedMcpTransport.Stdio, "docs-server", ["--read-only"], ["DOCS_FOLDER"], null, [], null);
    const serverId = await this.createAsync("sharedMcpServerCreate", definition.toJson());
    await this.methods.callAsync("sharedMcpProviderSet", { serverId, providerId, on: true });
    await this.methods.callAsync("sharedMcpTeammateSet", { serverId, teammateId, setting: SharedMcpSetting.On });
  }

  private async talkAsync(chatId: string, teammateId: string, providerId: string): Promise<void> {
    this.claude.turn = SampleTurn.Steps;
    this.claude.text = "The page is **ready**.\n\n- One heading\n- One picture";
    await this.sendAsync(new MessageSendParams(chatId, "@Alice Build the page from this picture", null, null,
      [new AttachmentInput("sketch.png", "image/png", UpdateDataMaker.IMAGE, null)], [teammateId]));
    this.claude.turn = SampleTurn.Approval;
    this.claude.text = "It is published.";
    const asked = this.context.whenPublished("teamrun.approvalCreated");
    await this.methods.callAsync("messageSend", new MessageSendParams(chatId, "@Alice Publish it", null, null, [], [teammateId]).toJson());
    this.decided.push(await this.methods.readAsync("approvalDecide", { approvalId: JsonReader.fromValue(await asked).readString("id"), optionId: "allow" }));
    await this.methods.settleAsync(chatId);
    this.claude.turn = SampleTurn.Failure;
    this.claude.text = "I started on the next page.";
    await this.sendAsync(new MessageSendParams(chatId, "Now the second page", UpdateDataMaker.requestOf(this.claude), providerId));
  }

  private async stopAsync(chatId: string, providerId: string): Promise<void> {
    this.codex.text = "Here is a first idea.";
    await this.sendAsync(new MessageSendParams(chatId, "Any ideas?", UpdateDataMaker.requestOf(this.codex), providerId));
    this.codex.turn = SampleTurn.Hold;
    this.codex.text = "I am thinking of more.";
    await this.methods.callAsync("messageSend", new MessageSendParams(chatId, "More, please", UpdateDataMaker.requestOf(this.codex), providerId).toJson());
    await this.codex.whenHeldAsync();
    const last = (await this.methods.messagesAsync(chatId)).at(-1);
    await this.methods.callAsync("messageCancel", { messageId: last?.readString("id") ?? null });
    await this.methods.settleAsync(chatId);
  }

  private async waitAsync(chatId: string, providerId: string): Promise<void> {
    this.codex.turn = SampleTurn.Hold;
    this.codex.text = "I am reading the changes.";
    await this.methods.callAsync("messageSend", new MessageSendParams(chatId, "Write the notes", UpdateDataMaker.requestOf(this.codex), providerId).toJson());
    await this.codex.whenHeldAsync();
    const waiting = new MessageSendParams(chatId, "Keep them short", UpdateDataMaker.requestOf(this.codex), providerId);
    await this.methods.callAsync("waitingMessageAdd", new WaitingMessageAddParams(waiting, MessageDelivery.Queue).toJson());
  }

  private async arrangeAsync(chatIds: readonly string[], website: string, handbook: string, providerId: string): Promise<void> {
    const positions = await Promise.all(chatIds.map(async chatId => {
      const first = (await this.methods.messagesAsync(chatId))[0];
      return new ChatPosition(chatId, first?.readString("id") ?? "", first?.readInteger("sequence") ?? 0, 12);
    }));
    await this.methods.callAsync("readingPositionSave", new ReadingPositionSaveParams(positions).toJson());
    const layout = { projects: [handbook, website], collapsed: [handbook], pinned: chatIds.slice(0, 1) };
    await this.methods.callAsync("projectsLayoutSave", new ProjectsLayoutSaveParams(layout).toJson());
    const composer = { kind: "claude", model: SampleAdapter.model, effort: SampleAdapter.effort, providerId };
    await this.methods.callAsync("composerDefaultSave", new ComposerDefaultSaveParams(composer).toJson());
    const teammate = new DefaultTeammate(UpdateDataMaker.requestOf(this.claude), providerId);
    await this.methods.callAsync("defaultTeammateSet", new DefaultTeammateSetParams(teammate).toJson());
  }

  private async organizeAsync(leaderId: string, memberId: string): Promise<void> {
    const organizationId = await this.createAsync("organizationCreate", { name: "Studio", folder: null });
    const typeId = await this.createAsync("nodeTypeCreate", { organizationId, name: "Team", icon: null, color: null });
    const unit = await this.createAsync("departmentCreate", { organizationId, name: "Design", typeId, parent: { kind: "Person", id: null }, leaderId: null });
    const parent = { kind: "Department", id: unit };
    await this.methods.callAsync("teammatePlace", { organizationId, teammateId: leaderId, parent, order: 0 });
    await this.methods.callAsync("teammatePlace", { organizationId, teammateId: memberId, parent, order: 1 });
    await this.methods.callAsync("organizationLayoutSave", { organizationId, layout: { collapsed: [unit] } });
  }

  private async sendAsync(message: MessageSendParams): Promise<void> {
    await this.methods.callAsync("messageSend", message.toJson());
    await this.methods.settleAsync(message.chatId);
  }

  private async createAsync(method: string, payload: JsonValue): Promise<string> {
    return (await this.methods.readAsync(method, payload)).readString("id");
  }

  private static requestOf(adapter: SampleAdapter): RequestedSettings {
    return new RequestedSettings(adapter.descriptor.id, SampleAdapter.model, SampleAdapter.effort);
  }
}
