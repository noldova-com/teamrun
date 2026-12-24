/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { ShellClients } from "@noldova/desktop.protocol";
import { RequestContext } from "@noldova/desktop.runtime";
import { ApprovalAsk, type ITurnListener, ProviderKindRegistry, TurnDetail } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, DetailKind, Harness, MessageListParams, MessageSendParams, ProviderCreateParams,
  TeammateCreateParams } from "@noldova/teamrun.protocol";
import { Resources, RuntimePart } from "@noldova/teamrun.runtime";

import { CheckpointsModule } from "./checkpoints-module.fixture.js";
import { GivenRegistries } from "./given-registries.fixture.js";
import { HeldTurnAdapter } from "./held-turn-adapter.fixture.js";
import { IdentifiedResult } from "./identified-result.fixture.js";
import { PowerCutDatabase } from "./power-cut-database.fixture.js";
import { RecordingPartContext } from "./recording-part-context.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class RunningReplyScene implements AsyncDisposable {
  private readonly resources: AsyncDisposableStack;
  private readonly context: RecordingPartContext;
  private readonly listener: ITurnListener;
  private readonly endAsync: () => Promise<void>;
  private readonly timer: ManualTimer;
  private readonly providerId: string;

  public readonly database: PowerCutDatabase;
  public readonly adapter: HeldTurnAdapter;
  public readonly teammateId: string;
  public readonly chatId: string;
  public readonly otherChatId: string;

  private constructor(resources: AsyncDisposableStack, context: RecordingPartContext, database: PowerCutDatabase, adapter: HeldTurnAdapter, listener: ITurnListener,
    endAsync: () => Promise<void>, timer: ManualTimer, providerId: string, teammateId: string, chatId: string, otherChatId: string) {
    this.resources = resources;
    this.context = context;
    this.database = database;
    this.adapter = adapter;
    this.listener = listener;
    this.endAsync = endAsync;
    this.timer = timer;
    this.providerId = providerId;
    this.teammateId = teammateId;
    this.chatId = chatId;
    this.otherChatId = otherChatId;
  }

  public static async startAsync(): Promise<RunningReplyScene> {
    await using resources = new AsyncDisposableStack();
    const directory = resources.use(new TemporaryDirectory());
    const database = resources.use(await PowerCutDatabase.openAsync(directory.path));
    const checkpoints = resources.use(await CheckpointsModule.startAsync());
    const adapter = new HeldTurnAdapter();
    const timer = new ManualTimer();
    const registry = new ProviderKindRegistry();
    registry.register(adapter);
    const context = new RecordingPartContext(directory.path, database, directory.path, checkpoints.services);
    const part = new RuntimePart(new GivenRegistries(registry), "1.2.3", undefined, undefined, timer);
    await part.activateAsync(context);
    let ending: Promise<void> | null = null;
    const endAsync = (): Promise<void> => ending ??= part.deactivateAsync();
    resources.defer(async () => {
      if (Object.isNull(ending))
        await endAsync();
    });

    const idOfAsync = async (method: string, payload: JsonValue): Promise<string> => IdentifiedResult.fromJson(await RunningReplyScene.callOnAsync(context, method, payload)).id;
    const project = await idOfAsync("teamrun.projectOpen", { rootPath: directory.path });
    const chat = await idOfAsync("teamrun.chatCreate", { projectId: project, title: "The running reply" });
    const other = await idOfAsync("teamrun.chatCreate", { projectId: project, title: "Another chat" });
    const provider = await idOfAsync("teamrun.providerCreate", new ProviderCreateParams(HeldTurnAdapter.id, "Work", directory.resolve("profiles")).toJson());
    const alice = await idOfAsync("teamrun.teammateCreate", new TeammateCreateParams("Alice", "Alice", provider, Harness.Provider, null, null).toJson());
    const turn = adapter.nextTurnAsync();
    await RunningReplyScene.callOnAsync(context, "teamrun.messageSend", new MessageSendParams(chat, "@Alice begin", null, null, [], [alice]).toJson());
    return new RunningReplyScene(resources.move(), context, database, adapter, await turn, endAsync, timer, provider, alice, chat, other);
  }

  public teammateParams(name: string): TeammateCreateParams {
    return new TeammateCreateParams(name, null, this.providerId, Harness.Provider, null, null);
  }

  public callAsync(method: string, payload: JsonValue): Promise<unknown> {
    return RunningReplyScene.callOnAsync(this.context, method, payload);
  }

  public streamAsync(text: string): Promise<void> {
    return this.listener.onDetailAsync(new TurnDetail(DetailKind.Text, text, null, null));
  }

  public askAsync(): Promise<string> {
    return this.listener.onApprovalRequested(new ApprovalAsk("ask", ApprovalKind.Command, "command", "npm test", null,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once), new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)]));
  }

  public async nextApprovalAsync(): Promise<string> {
    return JsonReader.fromValue(await this.context.whenPublished("teamrun.approvalCreated")).readString("id");
  }

  public countPublished(name: string): number {
    return this.context.published.get(name)?.length ?? 0;
  }

  public shownNotices(): string {
    return this.context.shownNotices().map(t => t.kind.text).join();
  }

  public shownNoticeTexts(): string {
    return this.context.shownNotices().map(t => t.text).join();
  }

  public async waitLongAsync(): Promise<void> {
    for (let waited = 0; waited <= Resources.diskWaitNoticeDelay; waited += Resources.diskRetryPause)
      await this.retryDiskAsync();
  }

  public async retryDiskAsync(): Promise<void> {
    this.timer.advance(Resources.diskRetryPause);
    await new Promise(resolve => setImmediate(resolve));
  }

  public closeAsync(): Promise<void> {
    return this.endAsync();
  }

  public async readReplyAsync(): Promise<string> {
    return JSON.stringify(await this.callAsync("teamrun.messageList", new MessageListParams(this.chatId, null).toJson()));
  }

  public [Symbol.asyncDispose](): Promise<void> {
    this.database.backgroundSaves.release();
    return this.resources.disposeAsync();
  }

  private static async callOnAsync(context: RecordingPartContext, method: string, payload: JsonValue): Promise<unknown> {
    const handler = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new Error(`The part did not register ${method}.`);
    return handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1));
  }
}
