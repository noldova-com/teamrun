/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatEngine, type ITimer, OwedPushes, Resources } from "@noldova/teamrun.core";
import { type Chat, Message, MessageStatus } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";

class CountedRounds implements ITimer {
  public readonly waits: number[] = [];
  private readonly rounds: readonly (() => void)[];
  private readonly stop: AbortController;

  public constructor(stop: AbortController, rounds: readonly (() => void)[] = []) {
    this.stop = stop;
    this.rounds = [...rounds];
  }

  public now(): number {
    return 0;
  }

  public delayAsync(milliseconds: number): Promise<void> {
    const round = this.rounds[this.waits.length];
    this.waits.push(milliseconds);
    if (Object.isUndefined(round))
      this.stop.abort();
    else
      round();
    return Promise.resolve();
  }
}

@TestClass
export class OwedPushesTests {
  private static async pushUntilAsync(host: CoreHost, clone: PushedClone, chat: Chat, end: () => Promise<unknown>): Promise<Message> {
    const recorder = PushRecording.recorderOf(host);
    const subscription = host.events.subscribe(recorder);
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = async () => {
      await host.adapter.lastListener?.onDetailAsync(Listed.at(PushRecording.ended("git push origin one && gh pr checks --watch", "a",
        { shellOutput: "To github.com:noldova-com/app.git\n * [new branch]      one -> one" }), 0));
      clone.push("one", new Date().toISOString());
      await recorder.whenIdleAsync();
      subscription[Symbol.dispose]();
      held.resolve();
    };
    host.adapter.holdUntilAbort = true;
    const asked = PushRecording.askHeldAsync(host, chat, "Push");
    await held.promise;
    await end();
    host.adapter.holdUntilAbort = false;
    await host.engine.shutdown();
    return await asked;
  }

  private static async settleAsync(host: CoreHost, remotes: FakePushRemotes, rounds: readonly (() => void)[] = []): Promise<readonly number[]> {
    const stop = new AbortController();
    const timer = new CountedRounds(stop, rounds);
    await new OwedPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, timer).runAsync(stop.signal);
    return timer.waits;
  }

  @TestMethod
  public async recordsAtTheNextStartWhatAReplyPushedThatTheAppsEndInterrupted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);

    const reply = await OwedPushesTests.pushUntilAsync(host, new PushedClone(join(project.rootPath, "app")), chat, () => host.engine.shutdown());
    const owed = await PushRecording.owedAsync(host);
    const before = await PushRecording.pushesAsync(host);
    const waits = await OwedPushesTests.settleAsync(host, new FakePushRemotes());

    Assert.areEqual(`${reply.id} `, `${owed} ${before}`);
    Assert.areEqual("noldova-com/app:one", await PushRecording.pushesAsync(host));
    Assert.areEqual("", await PushRecording.owedAsync(host));
    Assert.areEqual([Resources.owedPushesWait].join(), waits.join());
  }

  @TestMethod
  public async recordsWhatAReplyPushedThatACrashLeftOpenOnceReconcilingEndedIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events);
    const seen: string[] = [];

    await OwedPushesTests.pushUntilAsync(host, new PushedClone(join(project.rootPath, "app")), chat, async () => {
      await OwedPushesTests.settleAsync(host, new FakePushRemotes());
      seen.push(await PushRecording.pushesAsync(host), `${(await PushRecording.owedAsync(host)).length > 0}`);
      seen.push(Listed.at(await engine.reconcileAsync(), 0).status);
      await OwedPushesTests.settleAsync(host, new FakePushRemotes());
    });

    Assert.areEqual(["", "true", MessageStatus.Interrupted].join(), seen.join());
    Assert.areEqual("noldova-com/app:one", await PushRecording.pushesAsync(host));
    Assert.areEqual("", await PushRecording.owedAsync(host));
  }

  @TestMethod
  public async triesAgainWhatCouldNotBeReadOnceGitIsReadyAndAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const remotes = new FakePushRemotes();
    remotes.isReady = false;
    const recorder = PushRecording.recorderOf(host, remotes);
    using _subscription = host.events.subscribe(recorder);
    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));
    await recorder.whenIdleAsync();
    const owed = await PushRecording.owedAsync(host);

    const waits = await OwedPushesTests.settleAsync(host, remotes, [() => {
      remotes.isReady = true;
      remotes.failure = new Error("no git");
    }, () => {
      remotes.failure = null;
    }]);

    Assert.areEqual(reply.id, owed);
    Assert.areEqual([Resources.pushRemotesWait, Resources.owedPushesWait, Resources.owedPushesWait].join(), waits.join());
    Assert.areEqual("noldova-com/app:one", await PushRecording.pushesAsync(host));
    Assert.areEqual("", await PushRecording.owedAsync(host));
  }

  @TestMethod
  public async readsAPushLogItCouldNotReadAgainForADay(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const [clone, broken] = [new PushedClone(join(project.rootPath, "app")), new PushedClone(join(project.rootPath, "broken"))];
    const head = join(broken.path, ".git", "refs", "remotes", "origin", "HEAD");
    const kept = join(project.rootPath, "HEAD");
    const recorder = PushRecording.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);

    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one two", "a"), () => {
      clone.push("one", new Date().toISOString());
      broken.push("two", new Date().toISOString());
      renameSync(head, kept);
      mkdirSync(head);
    });
    await recorder.whenIdleAsync();
    const first = `${await PushRecording.pushesAsync(host)} ${await PushRecording.owedAsync(host)}`;
    const old = new Message(reply.id, reply.chatId, reply.sequence, reply.author, reply.inReplyTo, reply.status, reply.details, reply.provenance,
      new Date(Date.now() - Resources.unreadPushLogLimit - 60_000).toISOString(), reply.startedAt, reply.endedAt);
    const isOldSettled = await recorder.recordAsync(old);
    renameSync(head, join(project.rootPath, "unreadable"));
    renameSync(kept, head);
    await OwedPushesTests.settleAsync(host, new FakePushRemotes());

    Assert.areEqual(`noldova-com/app:one ${reply.id}`, first);
    Assert.isTrue(isOldSettled);
    Assert.areEqual("noldova-com/app:one,noldova-com/broken:two", await PushRecording.pushesAsync(host));
    Assert.areEqual("", await PushRecording.owedAsync(host));
  }

  @TestMethod
  public async stopsBetweenTwoRepliesWhenTheAppClosesAndSaysWhyItStoppedOtherwise(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const stop = new AbortController();
    for (const id of ["m1", "m2"])
      await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO owedPushes (messageId) VALUES (?)", [id]));
    const recorder = PushRecording.recorderOf(host, remotes);
    const settleAsync = recorder.settleAsync.bind(recorder);
    recorder.settleAsync = async (id: string) => {
      await settleAsync(id);
      stop.abort();
    };

    await new OwedPushes(host.context, recorder, remotes, host.log, new CountedRounds(stop)).runAsync(stop.signal);
    const left = await PushRecording.owedAsync(host);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE owedPushes"));
    await OwedPushesTests.settleAsync(host, remotes);

    Assert.areEqual("m2", left);
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Reading the pushes of earlier replies stopped")), host.log.lines.join("\n"));
  }
}
