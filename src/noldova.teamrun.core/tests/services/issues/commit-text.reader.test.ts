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

    Assert.areEqual(`app origin/fix ${PushedClone.commit}`, remotes.asked.join());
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
    Assert.areEqual(`${failed},Couldn't read which issues pushed commits name: TypeError`, CommitTextReaderTests.failuresOf(host));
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
