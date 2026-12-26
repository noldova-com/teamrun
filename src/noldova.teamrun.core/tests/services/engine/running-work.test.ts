/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, TaskEnd, TaskStart, TurnDetail, type TurnRequest } from "@noldova/teamrun.core";
import {
  BackgroundTaskStatus,
  ChatFolderAttachParams,
  CommandStartParams,
  ChatCreateParams,
  ChatIdParams,
  ChatMoveParams,
  DetailKind,
  ErrorCode,
  type Message,
  MessageAuthor,
  MessageListParams,
  MessageSendParams,
  MethodName,
  Request,
  RequestedSettings,
  SenderEnvironment,
  SubAgentStartParams
} from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FolderChange } from "../../fixtures/folder-change.fixture.js";

@TestClass
export class RunningWorkTests {
  @TestMethod
  public async letsAChatChangeAndItsReplyEndWhileWhatACommandLeftRunsOnAndIsListed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const since = "2026-10-21T10:00:00.000Z";
    const stopped: string[] = [];
    host.adapter.holdTurn = async (): Promise<void> => {
      const listener = host.adapter.lastListener;
      await listener?.onDetailAsync(new TurnDetail(DetailKind.Command, "> npm start &", { tool: "Bash", toolUseId: "c1", title: "Start the server" }, "c1"));
      await listener?.onTaskStartedAsync(TaskStart.leftBy("c1", "npm start &", since, () => { stopped.push("c1"); return Promise.resolve(); }));
    };

    await RunningWorkTests.sendAsync(host, chat.id);
    await host.engine.waitForIdle();
    const lasting = await host.engine.readLastingWorkAsync();
    const moved = await RunningWorkTests.dispatchAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson());
    const listed = await host.tasks.listAsync(new ChatIdParams(chat.id));

    Assert.isFalse(moved.hasErrors);
    Assert.areEqual(0, lasting.length);
    Assert.areEqual(JSON.stringify([["npm start &", "Start the server", since, true, true]]),
      JSON.stringify(listed.map(t => [t.command, t.description, t.startedAt, t.isLeft, t.isRunning])));
    Assert.areEqual(0, stopped.length);
  }

  @TestMethod
  public async refusesAMoveAndAnAttachWhileABackgroundCommandRunsAndMovesOnceItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = RunningWorkTests.folder(host, "site");
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    await RunningWorkTests.sendAsync(host, chat.id);
    await host.engine.waitForIdle();
    const [command] = host.commands.started;
    Assert.isDefined(command);

    const refused = [
      await RunningWorkTests.refusalAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson()),
      await RunningWorkTests.refusalAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, site).toJson())
    ];
    command.end(0);
    await host.engine.waitForIdle();
    const moved = await RunningWorkTests.dispatchAsync(host, MethodName.ChatMove, new ChatMoveParams(chat.id, project.id).toJson());

    const running = [Resources.formatRunningCommand("npm test")];
    Assert.areEqual(JSON.stringify([
      [ErrorCode.Conflict, Resources.formatChatWorkRunning(Resources.chatMoveChange, running), chat.id],
      [ErrorCode.Conflict, Resources.formatChatWorkRunning(Resources.chatAttachChange, running), chat.id]
    ]), JSON.stringify(refused));
    Assert.isFalse(moved.hasErrors);
    Assert.areEqual(project.id, (await host.chats.findAsync(chat.id))?.projectId);
  }

  @TestMethod
  @TestData("attach")
  @TestData("detach")
  @TestData("move")
  public async refusesAChangeWhoseWaitForARewindOutlastedAReplyThatLeftABackgroundCommandRunning(change: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const activity = host.context.projectActivity;
    const [from, to] = [await host.openProjectAsync("from"), await host.openProjectAsync("to")];
    const chat = change === "move" ? await host.createChatAsync(from) : await host.chats.createAsync(new ChatCreateParams(null, null));
    const [first, second] = [RunningWorkTests.folder(host, "first"), RunningWorkTests.folder(host, "second")];
    if (change === "detach")
      await RunningWorkTests.dispatchAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, first).toJson());
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm test", "Run the tests"));
    };
    const asked = new Map([
      ["attach", new FolderChange(MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, second).toJson(), second, Resources.chatAttachChange)],
      ["detach", new FolderChange(MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, first).toJson(), host.context.chatFolders.pathOf(chat.id),
        Resources.chatDetachChange)],
      ["move", new FolderChange(MethodName.ChatMove, new ChatMoveParams(chat.id, to.id).toJson(), to.rootPath, Resources.chatMoveChange)]
    ]).get(change);
    if (Object.isUndefined(asked))
      throw new TypeError(change);
    const rewind = activity.enter(asked.rewound);
    const original = activity.whenReleasedAsync.bind(activity);
    const waits = mock.method(activity, "whenReleasedAsync", (): Promise<void> => {
      ChangeSignal.notify();
      return original();
    });
    let refused: readonly string[];
    try {
      const changing = RunningWorkTests.dispatchAsync(host, asked.method, asked.payload);
      await host.until("the wait for the rewind", () => waits.mock.callCount() > 0);
      await RunningWorkTests.sendAsync(host, chat.id);
      await host.engine.waitForIdle();
      activity.leave(rewind);
      const response = await changing;
      refused = [response.info?.name ?? "none", response.info?.message ?? "none"];
    }
    finally {
      activity.leave(rewind);
      waits.mock.restore();
      for (const command of host.commands.started)
        command.end(0);
      await host.engine.waitForIdle();
    }

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, Resources.formatChatWorkRunning(asked.label, [Resources.formatRunningCommand("npm test")])]), JSON.stringify(refused));
    const kept = await host.chats.findAsync(chat.id);
    Assert.areEqual(change === "detach" ? first : String(null), String(kept?.attachedFolder));
    Assert.areEqual(change === "move" ? from.id : String(null), String(kept?.projectId));
  }

  @TestMethod
  @TestData("free")
  @TestData("held")
  public async refusesADetachWhileAHelperRunsNamingItAndDetachesOnceItEndsAfterTheParentEndedEvenWhileItsEndIsStillBeingWritten(end: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const writing = Promise.withResolvers<void>();
    const written = Promise.withResolvers<void>();
    const endAsync = host.tasks.endAsync.bind(host.tasks);
    host.tasks.endAsync = async (messageId: string, ended: TaskEnd): Promise<void> => {
      if (end === "held") {
        writing.resolve();
        await written.promise;
      }
      await endAsync(messageId, ended);
    };
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = RunningWorkTests.folder(host, "site");
    Assert.isFalse((await RunningWorkTests.dispatchAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, site).toJson())).hasErrors);
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => {
      release = resolve;
    });
    let started = false;
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        await held;
        return;
      }
      if (!started) {
        started = true;
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      }
    };
    await RunningWorkTests.sendAsync(host, chat.id);
    await host.until("the running helper", async () => (await host.tasks.listAsync(new ChatIdParams(chat.id)))
      .some(t => !Object.isNull(t.subAgentId) && t.status === BackgroundTaskStatus.Running));

    const refused = await RunningWorkTests.refusalAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, site).toJson());
    release();
    if (end === "held")
      await writing.promise;
    written.resolve();
    await host.until("the helper's end and the wake reply it starts", async () => (await host.tasks.listAsync(new ChatIdParams(chat.id)))
      .every(t => t.status !== BackgroundTaskStatus.Running) && RunningWorkTests.allEnded(await host.messages.listAsync(new MessageListParams(chat.id, null))));
    await host.engine.waitForIdle();
    const detached = await RunningWorkTests.dispatchAsync(host, MethodName.ChatFolderDetach, new ChatFolderAttachParams(chat.id, site).toJson());

    Assert.areEqual(JSON.stringify([ErrorCode.Conflict,
      Resources.formatChatWorkRunning(Resources.chatDetachChange, [Resources.formatRunningHelper("Check the tests")]), chat.id]), JSON.stringify(refused));
    Assert.isFalse(detached.hasErrors);
    Assert.isNull((await host.chats.findAsync(chat.id))?.attachedFolder);
  }

  @TestMethod
  public async refusesOnlyTheChatWhoseEndedReplyStaysOpenForItsProvidersWork(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const other = await host.chats.createAsync(new ChatCreateParams(null, null));
    const site = RunningWorkTests.folder(host, "site");
    host.adapter.afterDetails = () => host.adapter.lastListener?.onTaskStartedAsync(new TaskStart("watch", "npm run watch", () => Promise.resolve(), null, false));
    await RunningWorkTests.sendAsync(host, chat.id);
    await host.engine.waitForIdle();
    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);

    const attachedOther = await RunningWorkTests.dispatchAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(other.id, site).toJson());
    const refused = await RunningWorkTests.refusalAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, site).toJson());
    await listener.onTaskEndedAsync(new TaskEnd("watch", BackgroundTaskStatus.Completed, 0));
    await host.engine.waitForIdle();
    const attached = await RunningWorkTests.dispatchAsync(host, MethodName.ChatFolderAttach, new ChatFolderAttachParams(chat.id, site).toJson());

    Assert.isFalse(attachedOther.hasErrors);
    Assert.areEqual(JSON.stringify([ErrorCode.Conflict, Resources.formatChatWorkRunning(Resources.chatAttachChange, [Resources.runningReplyWork]), chat.id]),
      JSON.stringify(refused));
    Assert.isFalse(attached.hasErrors);
    Assert.areEqual(site, (await host.chats.findAsync(chat.id))?.attachedFolder);
  }

  private static allEnded(messages: readonly Message[]): boolean {
    const replies = messages.filter(t => t.author === MessageAuthor.Provider);
    return replies.length >= 2 && replies.every(t => !Object.isNull(t.endedAt));
  }

  private static folder(host: CoreHost, name: string): string {
    const path = join(host.directory.path, name);
    mkdirSync(path, { recursive: true });
    return path;
  }

  private static async sendAsync(host: CoreHost, chatId: string): Promise<void> {
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Go", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static dispatchAsync(host: CoreHost, method: MethodName, payload: unknown): ReturnType<CoreHost["dispatcher"]["dispatch"]> {
    return host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
  }

  private static async refusalAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<readonly string[]> {
    const response = await RunningWorkTests.dispatchAsync(host, method, payload);
    return [response.info?.name ?? "none", response.info?.message ?? "none", response.info?.arguments.join() ?? "none"];
  }
}
