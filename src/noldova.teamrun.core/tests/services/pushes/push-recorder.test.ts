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
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { EarlierPushes, type ITimer, PushRecorder, TurnDetail } from "@noldova/teamrun.core";
import { type Chat, ChatCreateParams, ChatIdParams, CreatedPullRequest, DetailKind, Event, EventName, Harness, type Message, MessageAuthor,
  MessageDetail, MessageListParams, MessageSendParams, MethodName, PullRequestHead, PullRequestsMatch, PullRequestsMatchParams, PushedRepositoryList,
  RequestedSettings, Request, type Teammate, TeammateCreateParams, TeammateIdParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";

class StoppingTimer implements ITimer {
  private readonly remotes: FakePushRemotes;
  private readonly stop: AbortController;

  public constructor(remotes: FakePushRemotes, stop: AbortController) {
    this.remotes = remotes;
    this.stop = stop;
  }

  public now(): number {
    return 0;
  }

  public delayAsync(): Promise<void> {
    if (this.remotes.isReady)
      this.stop.abort();
    this.remotes.isReady = true;
    return Promise.resolve();
  }
}

@TestClass
export class PushRecorderTests {
  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static recorderOf(host: CoreHost, remotes: FakePushRemotes = new FakePushRemotes()): PushRecorder {
    return new PushRecorder(host.context, host.messages, remotes, host.events, host.log);
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string, teammate: Teammate | null, details: readonly TurnDetail[],
    pushWhileRunning: (() => void) | null = null): Promise<Message> {
    host.adapter.holdTurn = async () => {
      for (const [index, detail] of details.entries()) {
        if (index === details.length / 2)
          pushWhileRunning?.();
        await host.adapter.lastListener?.onDetailAsync(detail);
      }
    };
    await host.engine.sendAsync(Object.isNull(teammate)
      ? new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id)
      : new MessageSendParams(chat.id, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
    return Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), -1);
  }

  private static ended(command: string, id: string, extra: JsonObject = {}): readonly TurnDetail[] {
    return [new TurnDetail(DetailKind.Command, command, { command, status: "inProgress", ...extra }, id),
      new TurnDetail(DetailKind.Command, command, { command, status: "completed", ...extra }, id)];
  }

  private static startedWith(reply: Message, first: Message): Message {
    const { createdAt } = Listed.at(first.details, 0);
    return reply.withDetails(reply.details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, createdAt, t.parentSequence,
      t.clips, t.cuts, t.endedAt)));
  }

  private static async pushesAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT path, branch FROM branchPushes ORDER BY path, branch")))
      .map(t => `${t.readString("path")}:${t.readString("branch")}`).join();
  }

  private static async matchAsync(host: CoreHost, path: string, ...heads: readonly PullRequestHead[]): Promise<PullRequestsMatch> {
    return await PushRecorderTests.matchAfterAsync(host, path, null, ...heads);
  }

  private static async matchAfterAsync(host: CoreHost, path: string, after: string | null, ...heads: readonly PullRequestHead[]): Promise<PullRequestsMatch> {
    const answer = await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestsMatch,
      new PullRequestsMatchParams("github.com", path, heads, after).toJson()));
    return PullRequestsMatch.fromJson(answer.payload);
  }

  private static headOf(number: number, branch: string): PullRequestHead {
    return new PullRequestHead(number, branch, `https://github.com/pull/${number}`);
  }

  @TestMethod
  public async recordsOneTeammatesPushesFromThreeClonesOfTwoRepositoriesWhileItsBranchesChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const bob = await PushRecorderTests.teammateAsync(host, "Bob");
    const clones = ["app-1", "app-2", "web-1"].map(t => new PushedClone(join(project.rootPath, t)));
    const recorder = PushRecorderTests.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);
    const [one, others] = [PushRecorderTests.ended("git push origin one", "a"), PushRecorderTests.ended("git push origin two three", "b")];

    await PushRecorderTests.askAsync(host, chat, "@Bob push", bob, [Listed.at(one, 0), Listed.at(others, 0), Listed.at(one, 1), Listed.at(others, 1)], () => {
      const now = new Date().toISOString();
      Listed.at(clones, 0).push("one", now);
      Listed.at(clones, 0).push("two", now);
      Listed.at(clones, 1).push("three", now);
      Listed.at(clones, 2).push("one", now);
      Listed.at(clones, 2).push("mine", now);
    });
    await recorder.whenIdleAsync();
    const listed = PushedRepositoryList.fromJson((await host.dispatcher.dispatch(new Request("1", MethodName.PushedRepositoryList, null))).payload);
    const left = await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "one"), PushRecorderTests.headOf(2, "two"),
      PushRecorderTests.headOf(3, "foreign"));
    const again = await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "one"), PushRecorderTests.headOf(4, "three"));
    await PushRecorderTests.matchAsync(host, "noldova-com/web", PushRecorderTests.headOf(1, "one"));

    Assert.areEqual("noldova-com/app:one,noldova-com/app:three,noldova-com/app:two,noldova-com/web:one", await PushRecorderTests.pushesAsync(host));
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
    const recorder = PushRecorderTests.recorderOf(host);

    await recorder.recordAsync(await PushRecorderTests.askAsync(host, chat, "Build", null, PushRecorderTests.ended("npm run build", "a"),
      () => clone.push("person", new Date().toISOString())));
    await recorder.recordAsync(await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin other", "a"),
      () => clone.push("person", new Date().toISOString())));

    Assert.areEqual("", await PushRecorderTests.pushesAsync(host));
    Assert.areEqual(0, (await host.context.branchPushes.listRepositoriesAsync()).length);
  }

  @TestMethod
  public async recordsAScriptsPushThatOnlyItsResultShows(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecorderTests.recorderOf(host);
    using _subscription = host.events.subscribe(recorder);

    await PushRecorderTests.askAsync(host, chat, "Release", null, [
      new TurnDetail(DetailKind.Command, "release", { input: { command: "sh release.sh" }, toolUseId: "u1" }, "a"),
      new TurnDetail(DetailKind.Command, "push", { input: { command: "git push origin quiet" }, toolUseId: "u2" }, "c"),
      new TurnDetail(DetailKind.Note, "To github.com:noldova-com/app.git\n * [new branch] release -> release", { toolUseId: "u1", isError: false }, "b"),
      new TurnDetail(DetailKind.Note, "", { toolUseId: "u2", isError: false }, "d")], () => clone.push("release", new Date().toISOString()));
    await recorder.whenIdleAsync();

    Assert.areEqual("noldova-com/app:release", await PushRecorderTests.pushesAsync(host));
  }

  @TestMethod
  public async givesAPushTwoTeammatesNameToTheChatWhoseMainFolderIsTheCloneAndToBothOnlyWhenThatTies(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const home = await host.openProjectAsync("app");
    const root = await host.openProjectAsync("root");
    const [mine, hers, third] = [await host.createChatAsync(home), await host.createChatAsync(root), await host.createChatAsync(root)];
    const [bob, alice, carol] = [await PushRecorderTests.teammateAsync(host, "Bob"), await PushRecorderTests.teammateAsync(host, "Alice"),
      await PushRecorderTests.teammateAsync(host, "Carol")];
    const clone = new PushedClone(home.rootPath);
    const far = new PushedClone(join(root.rootPath, "far"));
    const recorder = PushRecorderTests.recorderOf(host);
    const details = PushRecorderTests.ended(`git -C "${home.rootPath}" push origin one; git push origin two`, "a");

    const first = await PushRecorderTests.askAsync(host, hers, "@Alice push", alice, details, () => {
      const now = new Date().toISOString();
      clone.push("one", now);
      far.push("two", now);
    });
    const second = await PushRecorderTests.askAsync(host, mine, "@Bob push", bob, details);
    const last = await PushRecorderTests.askAsync(host, third, "@Carol push", carol, details);
    for (const reply of [first, second, last])
      await recorder.recordAsync(PushRecorderTests.startedWith(reply, first));
    await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "one"));
    await PushRecorderTests.matchAsync(host, "noldova-com/far", PushRecorderTests.headOf(2, "two"));

    const numbers = await Promise.all([bob, alice, carol].map(async t => (await host.context.branchPushes.listOfTeammateAsync(t.id))
      .map(p => p.head.number).join("+")));
    Assert.areEqual("1,2,2", numbers.join());
  }

  @TestMethod
  public async takesAPullRequestFromTheOtherChatWhenTheClonesMainChatClaimsItsPushButNotOneItOpenedOrPushedItself(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const home = await host.openProjectAsync("app");
    const root = await host.openProjectAsync("root");
    const [mine, hers] = [await host.createChatAsync(home), await host.createChatAsync(root)];
    const [bob, alice] = [await PushRecorderTests.teammateAsync(host, "Bob"), await PushRecorderTests.teammateAsync(host, "Alice")];
    const clone = new PushedClone(home.rootPath);
    const other = new PushedClone(join(root.rootPath, "app-2"));
    const recorder = PushRecorderTests.recorderOf(host);
    const details = PushRecorderTests.ended(`git -C "${home.rootPath}" push origin lost opened both`, "a");
    const heads = [PushRecorderTests.headOf(1, "lost"), PushRecorderTests.headOf(2, "opened"), PushRecorderTests.headOf(3, "both")];
    const first = await PushRecorderTests.askAsync(host, hers, "@Alice push", alice, details, () => {
      for (const name of ["lost", "opened", "both"])
        clone.push(name, new Date().toISOString());
      other.push("both", new Date().toISOString());
    });
    const second = await PushRecorderTests.askAsync(host, mine, "@Bob push", bob, details);

    await recorder.recordAsync(PushRecorderTests.startedWith(first, first));
    await PushRecorderTests.matchAsync(host, "noldova-com/app", ...heads);
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.filter(t => t.chatId === hers.id).map(t => t.number).sort().join();
    const opened = new CreatedPullRequest(hers.id, "github.com", "noldova-com/app", 2, "opened", "https://github.com/pull/2", "2026-12-15T08:00:00.000Z");
    const isNew = await host.chats.recordPullRequestAsync(opened);
    await host.context.database.connection.runInTransactionAsync(t => host.context.branchPushes.giveCreatedAsync(hers.id, alice.id, opened.createdAt, opened.createdAt, t));
    await recorder.recordAsync(PushRecorderTests.startedWith(second, first));
    await PushRecorderTests.matchAsync(host, "noldova-com/app", ...heads);
    const kept = (await host.chats.listPullRequestsAsync()).pullRequests;

    Assert.areEqual("1,2,3 true", `${before} ${isNew}`);
    Assert.areEqual("2,3", kept.filter(t => t.chatId === hers.id).map(t => t.number).sort().join());
    Assert.areEqual("1,2,3", kept.filter(t => t.chatId === mine.id).map(t => t.number).sort().join());
    Assert.areEqual("2,3", (await host.context.branchPushes.listOfTeammateAsync(alice.id)).map(t => t.head.number).sort().join());
    Assert.areEqual("1,2,3", (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).sort().join());
    Assert.areEqual(1, host.listener.names().filter(t => t === EventName.PullRequestReleased).length);
  }

  @TestMethod
  public async namesTheNextUnmatchedBranchesAfterTheOneLastAskedAbout(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const names = Array.from({ length: 23 }, (_, index) => `b${index + 10}`);
    await PushRecorderTests.recorderOf(host).recordAsync(await PushRecorderTests.askAsync(host, chat, "Push", null,
      PushRecorderTests.ended(`git push origin ${names.join(" ")}`, "a"), () => {
        for (const name of names)
          clone.push(name, new Date().toISOString());
      }));

    const first = await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "b10"));
    const second = await PushRecorderTests.matchAfterAsync(host, "noldova-com/app", first.unmatchedBranches.at(-1) ?? null, PushRecorderTests.headOf(1, "b10"));

    Assert.areEqual(names.slice(1, 21).join(), first.unmatchedBranches.join());
    Assert.areEqual([...names.slice(21), ...names.slice(1, 19)].join(), second.unmatchedBranches.join());
  }

  @TestMethod
  public async keepsATeammatesPushesAndPullRequestsWhenItsChatIsDeletedAndForgetsTheDefaultTeammatesOnes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const [chat, plain] = [await host.createChatAsync(project), await host.createChatAsync(project)];
    const bob = await PushRecorderTests.teammateAsync(host, "Bob");
    const clone = new PushedClone(join(project.rootPath, "app"));
    const recorder = PushRecorderTests.recorderOf(host);
    await recorder.recordAsync(await PushRecorderTests.askAsync(host, chat, "@Bob push", bob, PushRecorderTests.ended("git push origin one later", "a"), () => {
      clone.push("one", new Date().toISOString());
      clone.push("later", new Date().toISOString());
    }));
    await recorder.recordAsync(await PushRecorderTests.askAsync(host, plain, "Push", null, PushRecorderTests.ended("git push origin plain", "a"),
      () => clone.push("plain", new Date().toISOString())));
    await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "one"), PushRecorderTests.headOf(2, "plain"));
    const before = (await host.chats.listPullRequestsAsync()).pullRequests.map(t => t.number).sort().join();

    await host.chats.deleteAsync(new ChatIdParams(chat.id));
    await host.chats.deleteAsync(new ChatIdParams(plain.id));
    await PushRecorderTests.matchAsync(host, "noldova-com/app", PushRecorderTests.headOf(1, "one"), PushRecorderTests.headOf(3, "later"),
      PushRecorderTests.headOf(4, "plain"));
    const kept = (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).sort().join();
    const pushes = await PushRecorderTests.pushesAsync(host);
    await host.teammates.deleteAsync(new TeammateIdParams(bob.id));

    Assert.areEqual("1,2", before);
    Assert.areEqual("1,3", kept);
    Assert.areEqual("noldova-com/app:later,noldova-com/app:one", pushes);
    Assert.areEqual(0, (await host.chats.listPullRequestsAsync()).pullRequests.length);
    Assert.areEqual("", await PushRecorderTests.pushesAsync(host));
    Assert.areEqual(0, (await host.context.branchPushes.listOfTeammateAsync(bob.id)).length);
  }

  @TestMethod
  public async givesAPullRequestTeamRunsToolOpenedToItsTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PushRecorderTests.teammateAsync(host, "Bob");
    const opened = [new TurnDetail(DetailKind.Note, "open", { servedTool: "git_github_pr_create", servedInput: {}, status: "inProgress" }, "a"),
      new TurnDetail(DetailKind.Note, "open", { servedTool: "git_github_pr_create", servedInput: {}, status: "completed" }, "a")];
    const reply = await PushRecorderTests.askAsync(host, chat, "@Bob open", bob, opened);
    await host.chats.recordPullRequestAsync(new CreatedPullRequest(chat.id, "github.com", "noldova-com/app", 7, "one", "https://github.com/pull/7",
      reply.details.find(t => !Object.isNull(t.endedAt))?.endedAt ?? ""));
    await host.chats.recordPullRequestAsync(new CreatedPullRequest(chat.id, "github.com", "noldova-com/app", 8, "two", "https://github.com/pull/8",
      "2026-01-01T00:00:00.000Z"));

    await PushRecorderTests.recorderOf(host).recordAsync(reply);

    Assert.areEqual("7", (await host.context.branchPushes.listOfTeammateAsync(bob.id)).map(t => t.head.number).join());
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
    const recorder = PushRecorderTests.recorderOf(host, remotes);
    const reply = await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    await recorder.recordAsync(reply);
    remotes.failure = new Error("no git");
    using _subscription = host.events.subscribe(recorder);
    await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));
    await recorder.whenIdleAsync();

    Assert.areEqual("", await PushRecorderTests.pushesAsync(host));
    Assert.isTrue(host.log.lines.some(t => t.includes(`The push log of ${broken.path} couldn't be read`)), host.log.lines.join("\n"));
    Assert.isTrue(host.log.lines.some(t => t.includes("weren't recorded: Error")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async readsEarlierRepliesInStepsAndGoesOnWhereItStoodAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const names = ["b1", "b2", "b3", "b4"];
    for (const name of names)
      await PushRecorderTests.askAsync(host, chat, `Push ${name}`, null, PushRecorderTests.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    await PushRecorderTests.askAsync(host, chat, "Look", null, PushRecorderTests.ended("ls", "a"));
    const remotes = new FakePushRemotes();
    remotes.isReady = false;
    const recorder = PushRecorderTests.recorderOf(host, remotes);
    const stop = new AbortController();

    await new EarlierPushes(host.context, host.messages, recorder, remotes, host.log, new StoppingTimer(remotes, stop)).runAsync(stop.signal);
    const first = await PushRecorderTests.pushesAsync(host);
    await new EarlierPushes(host.context, host.messages, recorder, remotes, host.log, new RecordedRests()).runAsync(new AbortController().signal);
    const owed = await host.context.database.connection.queryAsync(new SqlQuery("SELECT position FROM earlierPushes"));

    Assert.isTrue(first.startsWith("noldova-com/app:b1,noldova-com/app:b2") && !first.includes("b4"), first);
    Assert.areEqual(names.map(t => `noldova-com/app:${t}`).join(), await PushRecorderTests.pushesAsync(host));
    Assert.areEqual(0, owed.length);
  }

  @TestMethod
  public async stopsReadingEarlierRepliesAfterTheOneItReadsWhenTheAppCloses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    for (const name of ["b1", "b2"])
      await PushRecorderTests.askAsync(host, chat, `Push ${name}`, null, PushRecorderTests.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    const remotes = new FakePushRemotes();
    const stop = new AbortController();
    remotes.onRead = () => stop.abort();

    await new EarlierPushes(host.context, host.messages, PushRecorderTests.recorderOf(host, remotes), remotes, host.log, new RecordedRests())
      .runAsync(stop.signal);
    const owed = await host.context.database.connection.queryAsync(new SqlQuery("SELECT position FROM earlierPushes"));

    Assert.areEqual("noldova-com/app:b1", await PushRecorderTests.pushesAsync(host));
    Assert.areEqual(1, owed.length);
  }

  @TestMethod
  public async recordsAPushFromACloneInTheOwnFolderOfAChatWithoutAProject(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.chats.createAsync(new ChatCreateParams(null, null));
    const clone = new PushedClone(join(host.context.chatFolders.pathOf(chat.id), "app"));
    const reply = await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));

    await PushRecorderTests.recorderOf(host).recordAsync(reply);

    Assert.areEqual("noldova-com/app:one", await PushRecorderTests.pushesAsync(host));
  }

  @TestMethod
  public async passesOverAnEarlierReplyThatFailsAndSaysWhyItStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));
    const remotes = new FakePushRemotes();
    remotes.failure = new Error("no git");
    const recorder = PushRecorderTests.recorderOf(host, remotes);
    const earlier = new EarlierPushes(host.context, host.messages, recorder, remotes, host.log, new RecordedRests());

    await earlier.runAsync(new AbortController().signal);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE earlierPushes"));
    await earlier.runAsync(new AbortController().signal);

    Assert.isTrue(host.log.lines.some(t => t.includes("weren't recorded: Error")), host.log.lines.join("\n"));
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Reading the pushes of earlier replies stopped")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async ignoresAReplyWhoseChatIsGoneAndEventsWithoutAPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const recorder = PushRecorderTests.recorderOf(host);
    const reply = await PushRecorderTests.askAsync(host, chat, "Push", null, PushRecorderTests.ended("git push origin one", "a"));
    await host.chats.deleteAsync(new ChatIdParams(chat.id));

    await recorder.recordAsync(reply);
    recorder.onEvent(new Event(EventName.StateInvalidated, null));
    recorder.onEvent(new Event(EventName.MessageUpdated, reply.toJson()));
    for (const detail of reply.details.filter(t => t.kind === DetailKind.Command))
      recorder.onEvent(new Event(EventName.DetailUpdated, { messageId: reply.id, detail: detail.toJson() }));
    recorder.onEvent(new Event(EventName.MessageUpdated, reply.toJson()));
    await recorder.whenIdleAsync();

    Assert.areEqual("", await PushRecorderTests.pushesAsync(host));
  }
}
