/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TurnDetail } from "@noldova/teamrun.core";
import { ChatCreateParams, ChatIdParams, DetailKind, Event, EventName, MethodName, PushedRepositoryList, Request } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";

@TestClass
export class PushRecorderTests {
  @TestMethod
  public async recordsOneTeammatesPushesFromThreeClonesOfTwoRepositoriesWhileItsBranchesChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const clones = ["app-1", "app-2", "web-1"].map(t => new PushedClone(join(project.rootPath, t)));
    const recorder = PushRecording.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);
    const [one, others] = [PushRecording.ended("git push origin one; git -C ../web-1 push origin one", "a"),
      PushRecording.ended("git push origin two three", "b")];

    await PushRecording.askAsync(host, chat, "@Bob push", bob, [Listed.at(one, 0), Listed.at(others, 0), Listed.at(one, 1), Listed.at(others, 1)], () => {
      const now = new Date().toISOString();
      Listed.at(clones, 0).push("one", now);
      Listed.at(clones, 0).push("two", now);
      Listed.at(clones, 1).push("three", now);
      Listed.at(clones, 2).push("one", now);
      Listed.at(clones, 2).push("mine", now);
    });
    await recorder.whenIdleAsync();
    const listed = PushedRepositoryList.fromJson((await host.dispatcher.dispatch(new Request("1", MethodName.PushedRepositoryList, null))).payload);
    const left = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"), PushRecording.openedOf(2, "two"),
      PushRecording.openedOf(3, "foreign"));
    const again = await PushRecording.matchAsync(host, "noldova-com/app", PushRecording.openedOf(1, "one"), PushRecording.openedOf(4, "three"));
    await PushRecording.matchAsync(host, "noldova-com/web", PushRecording.openedOf(1, "one"));

    Assert.areEqual("noldova-com/app:one,noldova-com/app:three,noldova-com/app:two,noldova-com/web:one", await PushRecording.pushesAsync(host));
    Assert.areEqual("noldova-com/app,noldova-com/web", listed.repositories.map(t => t.path).sort().join());
    Assert.areEqual("three", left.unmatchedBranches.join());
    Assert.areEqual("two", again.unmatchedBranches.join());
    Assert.areEqual("app#1,app#2,app#4", (await host.chats.listPullRequestsAsync()).pullRequests.map(t => `${t.path.slice(12)}#${t.number}`).sort().join());
    Assert.areEqual(3, (await host.context.branchPushes.listOfTeammateAsync(bob.id)).length);
    Assert.areEqual(3, host.listener.names().filter(t => t === EventName.PullRequestCreated).length);
    Assert.isTrue(host.listener.names().includes(EventName.BranchPushed));
  }

  @TestMethod
  public async leavesThePersonsOwnPushDuringAReplyToNobody(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecording.recorderOf(host);

    await recorder.recordAsync(await PushRecording.askAsync(host, chat, "Build", null, PushRecording.ended("npm run build", "a"),
      () => clone.push("person", new Date().toISOString())));
    await recorder.recordAsync(await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin other", "a"),
      () => clone.push("person", new Date().toISOString())));

    Assert.areEqual("", await PushRecording.pushesAsync(host));
    Assert.areEqual(0, (await host.context.branchPushes.listRepositoriesAsync()).length);
  }

  @TestMethod
  public async recordsAScriptsPushThatOnlyItsResultShows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecording.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);

    await PushRecording.askAsync(host, chat, "Release", null, [
      new TurnDetail(DetailKind.Command, "release", { input: { command: "sh release.sh" }, toolUseId: "u1" }, "a"),
      new TurnDetail(DetailKind.Command, "push", { input: { command: "git push origin quiet" }, toolUseId: "u2" }, "c"),
      new TurnDetail(DetailKind.Note, "To github.com:noldova-com/app.git\n * [new branch] release -> release", { toolUseId: "u1", isError: false }, "b"),
      new TurnDetail(DetailKind.Note, "", { toolUseId: "u2", isError: false }, "d")], () => clone.push("release", new Date().toISOString()));
    await recorder.whenIdleAsync();

    Assert.areEqual("noldova-com/app:release", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async writesALogItCannotReadAndAFailureToTheLogAndPassesOverARemoteWithNoAddress(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const broken = new PushedClone(join(project.rootPath, "broken"));
    broken.push("one", new Date().toISOString());
    mkdirSync(join(broken.path, ".git", "logs", "refs", "remotes", "fork"), { recursive: true });
    mkdirSync(join(broken.path, ".git", "refs", "remotes", "fork", "HEAD"), { recursive: true });
    const remotes = new FakePushRemotes();
    remotes.unknown.add("app");
    const recorder = PushRecording.recorderOf(host, remotes);
    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    await recorder.recordAsync(reply);
    remotes.failure = new Error("no git");
    using _subscription = host.events.subscribe(recorder);
    await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin two", "a"),
      () => clone.push("two", new Date().toISOString()));
    await recorder.whenIdleAsync();

    Assert.areEqual("", await PushRecording.pushesAsync(host));
    Assert.isTrue(host.log.lines.some(t => t.includes(`The push log of ${broken.path} couldn't be read`)), host.log.lines.join("\n"));
    Assert.isTrue(host.log.lines.some(t => t.includes("weren't recorded: Error")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async recordsAPushFromACloneInTheOwnFolderOfAChatWithoutAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const clone = new PushedClone(join(host.context.chatFolders.pathOf(chat.id), "app"));
    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    await PushRecording.recorderOf(host).recordAsync(reply);

    Assert.areEqual("noldova-com/app:one", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async ignoresAReplyWhoseChatIsGoneAndEventsWithoutAPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const recorder = PushRecording.recorderOf(host);
    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one", "a"));
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    await recorder.recordAsync(reply);
    recorder.onEvent(new Event(EventName.StateInvalidated, null));
    recorder.onEvent(new Event(EventName.MessageUpdated, reply.toJson()));
    for (const detail of reply.details.filter(t => t.kind === DetailKind.Command))
      recorder.onEvent(new Event(EventName.DetailUpdated, { messageId: reply.id, detail: detail.toJson() }));
    recorder.onEvent(new Event(EventName.MessageUpdated, reply.toJson()));
    await recorder.whenIdleAsync();

    Assert.areEqual("", await PushRecording.pushesAsync(host));
    Assert.areEqual("", await PushRecording.owedAsync(host));
  }

  @TestMethod
  public async owesARepliesPushesFromTheCommandsStartUntilTheyAreRecordedAfterItsEnd(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecording.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);
    const owed: string[] = [];
    host.adapter.holdTurn = async () => {
      for (const [index, detail] of PushRecording.ended("git push origin one; git push origin one", "a").entries()) {
        if (index === 1) {
          const now = new Date().toISOString();
          clone.push("one", now);
          clone.push("one", now);
        }
        await host.adapter.lastListener?.onDetailAsync(detail);
        await recorder.whenIdleAsync();
        owed.push(await PushRecording.owedAsync(host));
      }
    };

    const reply = await PushRecording.askHeldAsync(host, chat, "Push");
    await recorder.whenIdleAsync();

    Assert.areEqual([reply.id, reply.id].join(), owed.join());
    Assert.areEqual("", await PushRecording.owedAsync(host));
    Assert.areEqual("noldova-com/app:one", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async saysWhyItCouldNotNoteAnOwedReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const recorder = PushRecording.recorderOf(host);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE owedPushes"));

    await recorder.settleAsync((await PushRecording.askAsync(host, chat, "Look", null, PushRecording.ended("ls", "a"))).id);

    Assert.isTrue(host.log.lines.some(t => t.includes("weren't recorded: ")), host.log.lines.join("\n"));
  }
}
