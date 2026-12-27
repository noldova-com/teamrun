/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommitTextReader, IssueName, type ITimer, Resources, TeammateIssuesService } from "@noldova/teamrun.core";
import { Event, EventName, MethodName, type Project, Request, type Teammate, TeammateIdParams, TeammateIssueList } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";

class CountedWaits implements ITimer {
  public readonly waits: number[] = [];
  private readonly end: (waits: number) => void;

  public constructor(end: (waits: number) => void) {
    this.end = end;
  }

  public now(): number {
    return 0;
  }

  public delayAsync(milliseconds: number): Promise<void> {
    if (milliseconds >= Resources.pushRemotesWait) {
      this.waits.push(milliseconds);
      this.end(this.waits.length);
    }
    return Promise.resolve();
  }
}

@TestClass
export class CommitTextReaderTests {
  @TestMethod
  public async listsAnIssueOnlyAPushedCommitNames(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.messages.set("fix", ["Second", "First\n\nCloses #12, other#13"]);
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    using _subscription = host.events.subscribe(texts);
    const bob = await PushRecording.teammateAsync(host, "Bob");

    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), bob, remotes, "fix");
    await texts.whenIdleAsync();
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync("beta"), null, remotes, "nobodys");
    await texts.whenIdleAsync();

    Assert.areEqual(`app origin/fix new..${PushedClone.commit}`, remotes.asked.join());
    Assert.areEqual("noldova-com/app#12", await CommitTextReaderTests.listAsync(host));
    Assert.areEqual(1, host.listener.count(EventName.TeammateIssuesChanged));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM branchPushes"));
    Assert.areEqual(0, (await host.context.database.connection.queryAsync(new SqlQuery("SELECT pushId FROM pushTexts"))).length);
  }

  @TestMethod
  public async settlesAnIssueOnlyACommitNamesAndDropsItsTextWithTheTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.messages.set("fix", ["Closes #12"]);
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    using _subscription = host.events.subscribe(texts);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), bob, remotes, "fix");
    await texts.whenIdleAsync();
    const open = await CommitTextReaderTests.listAsync(host);

    await host.context.issues.settleAsync(new TeammateIssueList(await host.context.issues.listAsync()));
    const settled = await CommitTextReaderTests.listAsync(host);
    const kept = await CommitTextReaderTests.countKeptAsync(host);
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.TeammateDelete, new TeammateIdParams(bob.id).toJson()));

    Assert.areEqual("noldova-com/app#12", open);
    Assert.areEqual(String.empty, settled);
    Assert.areEqual("1 text, 1 settled", kept);
    Assert.isFalse(response.hasErrors);
    Assert.areEqual("0 text, 0 settled", await CommitTextReaderTests.countKeptAsync(host));
  }

  @TestMethod
  public async saysWhichClonesItCouldNotReadAndTriesThemAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.messagesFailure = new Error("broken");
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const bob = await PushRecording.teammateAsync(host, "Bob");
    const project = await host.openProjectAsync();
    await CommitTextReaderTests.pushAsync(host, project, bob, remotes, "fix", "other");

    const unreadAsync = async (): Promise<string> => {
      await CommitTextReaderTests.passAsync(texts, host);
      const { unreadCommits } = await new TeammateIssuesService(host.context, host.events).listAsync();
      return unreadCommits.map(t => `${t.teammateId === bob.id} ${t.folder.endsWith("app")}`).join();
    };
    const failed = await unreadAsync();
    const again = await unreadAsync();
    const heard = host.listener.count(EventName.TeammateIssuesChanged);
    remotes.messagesFailure = null;
    const read = await unreadAsync();
    const asked = remotes.asked.length;
    await unreadAsync();

    Assert.areEqual("true true", failed);
    Assert.areEqual(failed, again);
    Assert.areEqual(1, heard);
    Assert.areEqual("", read);
    Assert.areEqual(2, host.listener.count(EventName.TeammateIssuesChanged));
    Assert.areEqual(6, asked);
    Assert.areEqual(asked, remotes.asked.length);
    Assert.areEqual(4, host.log.lines.filter(t => t.startsWith("Couldn't read the messages of the commits pushed from ")).length);
  }

  @TestMethod
  public async countsAPushOnlyForTheCommitsItBroughtToABranchTwoTeammatesPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.messages.set("aaaaaaaaaa", ["Closes #12"]).set("bbbbbbbbbb", ["Closes #13"]);
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const project = await host.openProjectAsync();
    const [bob, cid] = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Cid")];
    const clone = new PushedClone(join(project.rootPath, "app"));
    const pushAsync = async (teammate: Teammate, commit: string, seconds: number): Promise<void> => {
      const at = (offset: number): string => new Date(Date.now() + (seconds + offset) * 1000).toISOString();
      const reply = await PushRecording.askAsync(host, await host.createChatAsync(project), `@${teammate.name} take #12`, teammate,
        PushRecording.ended("git -C app push origin fix", commit));
      clone.push("fix", at(0), commit);
      await host.context.issues.nameAsync(teammate.id, [new IssueName("", "", 12)], at(0));
      await PushRecording.recorderOf(host, remotes).recordAsync(PushRecording.movedTo(reply, at(-1), at(1)));
    };

    await pushAsync(bob, "aaaaaaaaaa", -1000);
    await pushAsync(cid, "bbbbbbbbbb", -500);
    await CommitTextReaderTests.passAsync(texts, host);

    Assert.areEqual("app origin/fix aaaaaaaaaa..bbbbbbbbbb,app origin/fix new..aaaaaaaaaa", remotes.asked.join());
    Assert.areEqual(`${bob.id}#12`, (await host.context.issues.listAsync()).map(t => `${t.teammateId}#${t.number}`).join());
  }

  @TestMethod
  public async tellsNoUnreadCloneOfADeletedTeammateWhenItsReadFailedBeforeOrFailsAfterwards(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const project = await host.openProjectAsync();
    const mates = [await PushRecording.teammateAsync(host, "Bob"), await PushRecording.teammateAsync(host, "Cid"), await PushRecording.teammateAsync(host, "Dan")];
    for (const [index, mate] of mates.entries())
      await CommitTextReaderTests.pushAsync(host, project, mate, remotes, `fix-${index}`);
    const unreadAsync = async (): Promise<string> => (await host.context.issues.listUnreadCommitsAsync(Date.now()))
      .map(t => String(mates.find(mate => mate.id === t.teammateId)?.name)).sort().join();
    const deleteAsync = async (index: number): Promise<void> => {
      await host.dispatcher.dispatch(new Request("r", MethodName.TeammateDelete, new TeammateIdParams(String(mates[index]?.id)).toJson()));
    };
    remotes.messagesFailure = new Error("broken");

    await CommitTextReaderTests.passAsync(texts, host);
    const all = await unreadAsync();
    await deleteAsync(0);
    const others = await unreadAsync();
    const held = Promise.withResolvers<void>();
    const asked = Promise.withResolvers<void>();
    remotes.onMessages = () => asked.resolve();
    remotes.hold = held.promise;
    const pass = CommitTextReaderTests.passAsync(texts, host);
    await asked.promise;
    await deleteAsync(1);
    held.resolve();
    await pass;

    Assert.areEqual("Bob,Cid,Dan", all);
    Assert.areEqual("Cid,Dan", others);
    Assert.areEqual("Dan", await unreadAsync());
  }

  @TestMethod
  public async tellsOfTheIssuesSavedBeforeALaterWriteFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const project = await host.openProjectAsync();
    await CommitTextReaderTests.pushAsync(host, project, await PushRecording.teammateAsync(host, "Bob"), remotes, "fix", "other");
    const { connection } = host.context.database;
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER refused BEFORE INSERT ON pushTexts WHEN (SELECT count(*) FROM pushTexts) > 0 "
      + "BEGIN SELECT RAISE(ABORT, 'full'); END"));
    remotes.messages.set("fix", ["Closes #12"]).set("other", ["Closes #12"]);

    await CommitTextReaderTests.passAsync(texts, host);
    const heard = host.listener.count(EventName.TeammateIssuesChanged);
    const listed = await CommitTextReaderTests.listAsync(host);
    await connection.executeAsync(new SqlQuery("DROP TRIGGER refused"));
    remotes.messages.set("fix", []).set("other", []);
    await CommitTextReaderTests.passAsync(texts, host);

    Assert.areEqual(1, heard);
    Assert.areEqual("noldova-com/app#12", listed);
    Assert.areEqual(1, host.listener.count(EventName.TeammateIssuesChanged));
    Assert.areEqual(3, remotes.asked.length);
  }

  @TestMethod
  public async tellsOfAnUnreadCloneUntilItsPushIsTooOldAlsoAfterAPassThatBroke(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const { connection } = host.context.database;
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), await PushRecording.teammateAsync(host, "Bob"), remotes, "fix", "other");
    const passAsync = async (): Promise<string> => {
      await CommitTextReaderTests.passAsync(texts, host);
      const { unreadCommits } = await new TeammateIssuesService(host.context, host.events).listAsync();
      return `${unreadCommits.length} unread, ${host.listener.count(EventName.TeammateIssuesChanged)} told`;
    };

    remotes.messagesFailure = new Error("broken");
    const failed = await passAsync();
    remotes.messagesFailure = null;
    await connection.executeAsync(new SqlQuery("CREATE TRIGGER refused BEFORE INSERT ON pushTexts BEGIN SELECT RAISE(ABORT, 'full'); END"));
    const broke = await passAsync();
    await connection.executeAsync(new SqlQuery("UPDATE branchPushes SET pushedAt = '2026-01-01T00:00:00.000Z'"));
    const old = await passAsync();

    Assert.areEqual("1 unread, 1 told", failed);
    Assert.areEqual(failed, broke);
    Assert.areEqual("0 unread, 2 told", old);
    Assert.areEqual("0 unread, 2 told", await passAsync());
  }

  @TestMethod
  public async leavesOutARecentPushRecordedBeforeTheCommitBeforeWasKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    const { connection } = host.context.database;
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), await PushRecording.teammateAsync(host, "Bob"), remotes,
      "made", "moved", "upgraded");
    await connection.executeAsync(new SqlQuery("UPDATE branchPushes SET previousCommitId = 'cccccccccc' WHERE branch = 'moved'"));
    await connection.executeAsync(new SqlQuery("UPDATE branchPushes SET previousCommitId = NULL WHERE branch = 'upgraded'"));

    await CommitTextReaderTests.passAsync(texts, host);

    Assert.areEqual(`app origin/made new..${PushedClone.commit},app origin/moved cccccccccc..${PushedClone.commit}`, [...remotes.asked].sort().join());
    Assert.areEqual("made,moved", (await connection.queryAsync(new SqlQuery("SELECT branch FROM pushTexts JOIN branchPushes ON id = pushId ORDER BY branch")))
      .map(t => t.readString("branch")).join());
    Assert.areEqual("", CommitTextReaderTests.failuresOf(host));
  }

  @TestMethod
  public async readsNothingWithoutAGitModuleThatGivesMessagesOrOfAnOldPush(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.hasMessages = false;
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), await PushRecording.teammateAsync(host, "Bob"), remotes, "fix");

    await CommitTextReaderTests.passAsync(texts, host);
    remotes.hasMessages = true;
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE branchPushes SET pushedAt = '2026-01-01T00:00:00.000Z'"));
    await CommitTextReaderTests.passAsync(texts, host);

    Assert.areEqual(0, remotes.asked.length);
  }

  @TestMethod
  public async readsAtStartAndThenAfterEachWaitUntilItIsStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    remotes.messagesFailure = new Error("broken");
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), await PushRecording.teammateAsync(host, "Bob"), remotes, "fix");
    const stop = new AbortController();
    remotes.isReady = false;
    const timer = new CountedWaits(waits => {
      remotes.isReady = true;
      if (waits === 2)
        stop.abort();
    });

    await new CommitTextReader(host.context, remotes, host.events, host.log, stop.signal, timer).runAsync();

    Assert.areEqual([Resources.pushRemotesWait, Resources.owedPushesWait].join(), timer.waits.join());
    Assert.areEqual(2, remotes.asked.length);
  }

  @TestMethod
  public async stopsBetweenTwoPushesAndLogsNoFailureOfTheStoppedWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    await CommitTextReaderTests.pushAsync(host, await host.openProjectAsync(), await PushRecording.teammateAsync(host, "Bob"), remotes,
      "fix", "other");
    const stop = new AbortController();
    remotes.onMessages = () => stop.abort();

    await new CommitTextReader(host.context, remotes, host.events, host.log, stop.signal).runAsync();

    Assert.areEqual(1, remotes.asked.length);
    Assert.areEqual("", CommitTextReaderTests.failuresOf(host));
  }

  @TestMethod
  public async logsADatabaseThatFailsAndAWaitThatBreaks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const remotes = new FakePushRemotes();
    const texts = CommitTextReaderTests.readerOf(host, remotes);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE pushTexts"));
    await CommitTextReaderTests.passAsync(texts, host);
    const failed = CommitTextReaderTests.failuresOf(host);
    remotes.hasMessages = false;
    const broken = new CountedWaits(() => {
      throw new TypeError("broken");
    });

    await new CommitTextReader(host.context, remotes, host.events, host.log, new AbortController().signal, broken).runAsync();

    Assert.areNotEqual("", failed);
    Assert.areEqual(`${failed},${failed},Couldn't read which issues pushed commits name: TypeError`, CommitTextReaderTests.failuresOf(host));
  }

  private static readerOf(host: CoreHost, remotes: FakePushRemotes): CommitTextReader {
    return new CommitTextReader(host.context, remotes, host.events, host.log, new AbortController().signal, new RecordedRests());
  }

  private static async passAsync(texts: CommitTextReader, host: CoreHost): Promise<void> {
    using _subscription = host.events.subscribe(texts);
    host.events.publish(new Event(EventName.BranchPushed, null));
    host.events.publish(new Event(EventName.BranchPushed, null));
    await texts.whenIdleAsync();
  }

  private static failuresOf(host: CoreHost): string {
    return host.log.lines.filter(t => t.startsWith("Couldn't read which issues pushed commits name: ")).join();
  }

  private static async countKeptAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT (SELECT count(*) FROM pushTexts) || ' text, ' "
      + "|| (SELECT count(*) FROM settledIssues) || ' settled' AS kept"))).map(t => t.readString("kept")).join();
  }

  private static async listAsync(host: CoreHost): Promise<string> {
    return (await new TeammateIssuesService(host.context, host.events).listAsync()).issues.map(t => `${t.path}#${t.number}`).join();
  }

  private static async pushAsync(host: CoreHost, project: Project, teammate: Teammate | null, remotes: FakePushRemotes,
    ...branches: readonly string[]): Promise<void> {
    const clone = new PushedClone(join(project.rootPath, "app"));
    const command = `git -C app push origin ${branches.join(" ")}`;
    const text = Object.isNull(teammate) ? "Take #12" : `@${teammate.name} take #12`;
    const reply = await PushRecording.askAsync(host, await host.createChatAsync(project), text, teammate, PushRecording.ended(command, "call-1"), () => {
      for (const branch of branches)
        clone.push(branch, new Date().toISOString());
    });
    if (!Object.isNull(teammate))
      await host.context.issues.nameAsync(teammate.id, [new IssueName("", "", 12)], reply.createdAt);
    await PushRecording.recorderOf(host, remotes).recordAsync(Object.isNull(teammate) ? PushRecording.withoutTeammate(reply) : reply);
  }
}
