/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, LastingWorkKind, Resources, TaskEnd, TaskStart, TurnOutcome, TurnResult, TurnWake } from "@noldova/teamrun.core";
import {
  CommandStartParams,
  BackgroundTaskStatus,
  ChatIdParams,
  ChatRewindParams,
  Harness,
  type Message,
  MessageListParams,
  MessageSendParams,
  ObservedSettings,
  RequestedSettings,
  SenderEnvironment,
  SubAgentStartParams,
  type Teammate,
  TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class LastingWorksTests {
  @TestMethod
  public async reportsACommandThatOutlivesItsTurnAndItsWakeNamingTheTeammateAndStopsItThroughItsWork(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await LastingWorksTests.teammateAsync(host, "Ada");
    host.adapter.turnTexts = [["Started."]];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm run dev", "Serve"));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada serve it", null, null, [], [ada.id]));
    await host.engine.waitForIdle();
    const during = await host.engine.readLastingWorkAsync();
    await during.find(t => t.key.startsWith(Resources.lastingTaskKey))?.stop?.();
    await host.until("the stopped command's end", async () => (await host.engine.readLastingWorkAsync()).length === 0);

    Assert.areEqual(JSON.stringify([[LastingWorkKind.Command, "Ada's background task npm run dev is running.", true],
      [LastingWorkKind.Wait, "Ada is waiting for the background task Serve to wake it.", false]]),
      JSON.stringify(during.map(t => [t.kind, t.description, !Object.isNull(t.stop)])));
    Assert.areEqual("1", host.commands.started.map(t => t.stops).join());
  }

  @TestMethod
  public async reportsASubAgentThatOutlivesItsTurnAndItsWakeUntilItsWorkStopsIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await LastingWorksTests.teammateAsync(host, "Ada");
    host.adapter.turnTexts = [["Started."], ["Stopped."]];
    let started = false;
    host.adapter.holdTurn = async (request, signal) => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return request.prompt === "Slow." ? LastingWorksTests.abortOf(signal) : undefined;
      if (!started) {
        started = true;
        await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Slow", "Slow."));
      }
      return undefined;
    };
    let changes = 0;
    const unsubscribe = host.engine.onLastingWorkChanged(() => changes++);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada check it", null, null, [], [ada.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const during = await host.engine.readLastingWorkAsync();
    const changedDuring = changes;
    await during.find(t => t.key.startsWith(Resources.lastingSubAgentKey))?.stop?.();
    await host.until("the stopped sub-agent's work to end", async () => (await host.engine.readLastingWorkAsync()).length === 0);
    unsubscribe();

    Assert.areEqual(JSON.stringify([[LastingWorkKind.SubAgent, "Ada's sub-agent Slow is running.", true], [LastingWorkKind.Wait, "Ada is waiting for the sub-agent Slow to wake it.", false]]),
      JSON.stringify(during.map(t => [t.kind, t.description, !Object.isNull(t.stop)])));
    Assert.areEqual(2, changedDuring);
    Assert.isTrue(changes > changedDuring);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async reportsASubAgentAProviderRunsAsASubAgentAndItsCommandAsACommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const ada = await LastingWorksTests.teammateAsync(host, "Ada");
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const stopped: string[] = [];
    host.adapter.holdTurn = async () => {
      const listener = host.adapter.lastListener;
      await listener?.onTaskStartedAsync(new TaskStart("helper", "Check the tests", () => { stopped.push("helper"); return Promise.resolve(); }, "helper-1"));
      await listener?.onTaskStartedAsync(new TaskStart("watch", "npm run watch", () => Promise.resolve()));
      started.resolve();
      await release.promise;
      for (const id of ["helper", "watch"])
        await listener?.onTaskEndedAsync(new TaskEnd(id, BackgroundTaskStatus.Completed));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada check it", null, null, [], [ada.id]));
    await started.promise;
    const during = await host.engine.readLastingWorkAsync();
    await during.find(t => t.kind === LastingWorkKind.SubAgent)?.stop?.();
    release.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[LastingWorkKind.SubAgent, "Ada's sub-agent Check the tests is running."], [LastingWorkKind.Command, "Ada's background task npm run watch is running."]]),
      JSON.stringify(during.map(t => [t.kind, t.description])));
    Assert.areEqual("helper", stopped.join());
  }

  @TestMethod
  public async saysThatAReplyStoppedRunningWhileAnotherStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const ada = await LastingWorksTests.teammateAsync(host, "Ada");
    const release = Promise.withResolvers<void>();
    const answered = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("Slow.") ? release.promise : answered.promise;
    const slow = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada Slow.", null, null, [], [ada.id]));
    await host.adapter.requested(1);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(other.id, "Quick.", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.adapter.requested(2);
    const left = Promise.withResolvers<readonly string[]>();
    const unsubscribe = host.engine.onLastingWorkChanged(() => left.resolve(host.engine.runningReplies.map(t => t.messageId)));

    answered.resolve();
    const running = await left.promise;
    unsubscribe();
    release.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(slow.replies[0]?.id, running.join());
  }

  @TestMethod
  public async listsEachReplyThatRunsWithItsTeammatesNameUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const ada = await LastingWorksTests.teammateAsync(host, "Ada");
    const release = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => release.promise;

    const before = host.engine.runningReplies;
    const first = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada check it", null, null, [], [ada.id]));
    await host.adapter.requested(1);
    const second = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(other.id, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.adapter.requested(2);
    const during = host.engine.runningReplies;
    release.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(0, before.length);
    Assert.areEqual(JSON.stringify([[first.replies[0]?.id, "Ada"], [second.replies[0]?.id, "Fake provider"]]), JSON.stringify(during.map(t => [t.messageId, t.teammate])));
    Assert.areEqual(0, host.engine.runningReplies.length);
  }

  @TestMethod
  public async reportsAWakeWaitingForAnotherChatsRepliesUntilItIsSettledNamingThatChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project, "Release plan");
    const other = await host.createChatAsync(project, "Fixes");
    const asked = await LastingWorksTests.askDefaultAsync(host, chat.id);
    await LastingWorksTests.insertWakeAsync(host, chat.id, asked.id, other.id, "Waiting");

    const during = await host.engine.readLastingWorkAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chatWakes SET state = 'Delivered'"));
    const after = await host.engine.readLastingWorkAsync();

    Assert.areEqual(JSON.stringify([[`${Resources.lastingWakeKey}w1`, `${asked.teammateName ?? "Fake provider"} is waiting for the replies in the chat Fixes to wake it.`, false]]),
      JSON.stringify(during.map(t => [t.key, t.description, !Object.isNull(t.stop)])));
    Assert.areEqual(0, after.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async reportsAWakeHeldForItsFolderUntilTheHoldEndsOrItsChatIsDeletedAndSaysWhenItChanges(deletesChat: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    await LastingWorksTests.askDefaultAsync(host, other.id);
    await LastingWorksTests.askDefaultAsync(host, chat.id);
    const activity = host.context.projectActivity;
    const previewing = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.checkpoints.previewGate = (): Promise<void> => {
      previewing.resolve();
      return release.promise;
    };
    const firstOfOther = (await LastingWorksTests.chatAsync(host, other.id))[0]?.id ?? String.empty;
    const rewind = host.engine.rewindAsync(new ChatRewindParams(other.id, firstOfOther, true));
    await previewing.promise;
    const waiting = Promise.withResolvers<void>();
    const whenReleased = activity.whenReleasedAsync.bind(activity);
    activity.whenReleasedAsync = (): Promise<void> => {
      waiting.resolve();
      return whenReleased();
    };
    let changes = 0;
    const unsubscribe = host.engine.onLastingWorkChanged(() => changes++);

    const listener = host.adapter.lastListener;
    Assert.isNotNull(listener);
    const waking = listener.onWakeAsync(new TurnWake("task-1", "npm test"));
    await Promise.race([waiting.promise, waking]);
    const during = await host.engine.readLastingWorkAsync();
    if (deletesChat)
      await host.engine.forgetAsync([chat.id]);
    const afterDelete = await host.engine.readLastingWorkAsync();
    release.resolve();
    await rewind;
    const wake = await waking;
    wake?.end(new TurnResult(TurnOutcome.Completed, null, new ObservedSettings("fake", null, null, null), null));
    await host.engine.waitForIdle();
    const after = await host.engine.readLastingWorkAsync();
    unsubscribe();

    Assert.areEqual(JSON.stringify([[LastingWorkKind.Wait, "Fake provider's wake is waiting for alpha to be free.", false]]),
      JSON.stringify(during.map(t => [t.kind, t.description, !Object.isNull(t.stop)])));
    Assert.isTrue(during.every(t => t.key.startsWith(Resources.lastingHeldWakeKey)));
    Assert.areEqual(deletesChat ? 0 : 1, afterDelete.length);
    Assert.areEqual(deletesChat ? 2 : 3, changes);
    Assert.areEqual(0, after.length);
  }

  @TestMethod
  public async reportsAReadyWakeHeldForItsBusyFolderUntilTheFolderIsFreeAndTheWakeIsSent(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    await LastingWorksTests.askDefaultAsync(host, other.id);
    const asked = await LastingWorksTests.askDefaultAsync(host, chat.id);
    const previewing = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.checkpoints.previewGate = (): Promise<void> => {
      previewing.resolve();
      return release.promise;
    };
    const firstOfOther = (await LastingWorksTests.chatAsync(host, other.id))[0]?.id ?? String.empty;
    const rewind = host.engine.rewindAsync(new ChatRewindParams(other.id, firstOfOther, true));
    await previewing.promise;
    await LastingWorksTests.insertWakeAsync(host, chat.id, asked.id, other.id, "Ready", "Bob finished.", 1);
    const requests = host.adapter.requests.length;

    await host.engine.reconcileAsync();
    await host.until("the held wake's work", async () => (await host.engine.readLastingWorkAsync()).length > 0);
    const during = await host.engine.readLastingWorkAsync();
    release.resolve();
    await rewind;
    await host.adapter.requested(requests + 1);
    await host.until("the sent wake's work to end", async () => (await host.engine.readLastingWorkAsync()).length === 0);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[LastingWorkKind.Wait, "Fake provider's wake is waiting for alpha to be free.", false]]),
      JSON.stringify(during.map(t => [t.kind, t.description, !Object.isNull(t.stop)])));
    Assert.isTrue(during.every(t => t.key.startsWith(Resources.lastingHeldWakeKey)));
    Assert.isTrue(host.adapter.requests[requests]?.prompt.includes("Bob finished.") ?? false);
  }

  @TestMethod
  public async listsNoWakeHeldForAChatDeletedWhileTheWakeWasFindingItsFolder(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const other = await host.createChatAsync(project);
    await LastingWorksTests.askDefaultAsync(host, other.id);
    const asked = await LastingWorksTests.askDefaultAsync(host, chat.id);
    await LastingWorksTests.insertWakeAsync(host, chat.id, asked.id, other.id, "Ready", "Bob finished.", 1);
    const previewing = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    host.checkpoints.previewGate = (): Promise<void> => {
      previewing.resolve();
      return release.promise;
    };
    const firstOfOther = (await LastingWorksTests.chatAsync(host, other.id))[0]?.id ?? String.empty;
    let rewind = Promise.resolve();
    const projects = host.projects;
    const find = projects.findAsync.bind(projects);
    projects.findAsync = async (...args: Parameters<typeof find>): ReturnType<typeof find> => {
      projects.findAsync = find;
      const found = await find(...args);
      await host.chats.deleteAsync(new ChatIdParams(chat.id));
      await host.engine.forgetAsync([chat.id]);
      rewind = host.engine.rewindAsync(new ChatRewindParams(other.id, firstOfOther, true)).then(() => undefined);
      await previewing.promise;
      return found;
    };
    const activity = host.context.projectActivity;
    const whenReleased = activity.whenReleasedAsync.bind(activity);
    const holding = Promise.withResolvers<void>();
    activity.whenReleasedAsync = (): Promise<void> => {
      holding.resolve();
      return whenReleased();
    };

    await host.engine.reconcileAsync();
    await holding.promise;
    const during = await host.engine.readLastingWorkAsync();
    release.resolve();
    await rewind;
    await host.engine.waitForIdle();
    const after = await host.engine.readLastingWorkAsync();

    Assert.areEqual(0, during.length);
    Assert.areEqual(0, after.length);
  }

  @TestMethod
  public async namesAWakeWhoseReplyAndWatchedChatAreGoneAndListsNoTasksWithoutTheTasksService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await LastingWorksTests.insertWakeAsync(host, chat.id, "gone", "gone-chat", "Waiting");
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry, host.events);

    const work = await engine.readLastingWorkAsync();

    Assert.areEqual(JSON.stringify(["A teammate is waiting for the replies in the chat gone-chat to wake it."]), JSON.stringify(work.map(t => t.description)));
  }

  private static abortOf(signal: AbortSignal): Promise<void> {
    return signal.aborted ? Promise.resolve() : new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  }

  private static teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return host.providerOfAsync().then(t => host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, t.id, Harness.Provider, null, null)));
  }

  private static async askDefaultAsync(host: CoreHost, chatId: string): Promise<Message> {
    const sent = await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Ask", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const [reply] = sent.replies;
    Assert.isDefined(reply);
    return reply;
  }

  private static async insertWakeAsync(host: CoreHost, chatId: string, sourceMessageId: string, watchedChatId: string, state: string, text: string | null = null,
    hop: number | null = null): Promise<void> {
    const json = { id: "w1", kind: "Reply", chatId, sourceMessageId, watchedChatId, watchedIds: ["m-watched"], state, text, hop, createdAt: "t" };
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO chatWakes (id, chatId, state, json, updatedAt) VALUES (?, ?, ?, ?, 't')",
      ["w1", chatId, state, JSON.stringify(json)]));
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }
}
