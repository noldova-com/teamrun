/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolContent, ToolDescriptor, ToolFailure, ToolFailureCode, ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { IEventSink } from "@noldova/teamrun.core";
import { type CreatedPullRequest, type Event, EventName } from "@noldova/teamrun.protocol";
import { CreatedPullRequests, type ICreatedPullRequestStore, RuntimeToolSessions } from "@noldova/teamrun.runtime";

import { AwaitedCreatedPullRequests } from "../fixtures/awaited-created-pull-requests.fixture.js";
import { PullRequestToolDescriptor } from "../fixtures/pull-request-tool-descriptor.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { RecordingTool } from "../fixtures/recording-tool.fixture.js";
import { RegistryToolsContext } from "../fixtures/registry-tools-context.fixture.js";
import { SqliteFailure } from "../fixtures/sqlite-failure.fixture.js";

class KeptPullRequests implements ICreatedPullRequestStore {
  public readonly kept: CreatedPullRequest[] = [];
  public readonly teammates: (string | null)[] = [];
  public failure: Error | null = null;

  public recordPullRequestAsync(pullRequest: CreatedPullRequest, teammateId: string | null): Promise<boolean> {
    if (!Object.isNull(this.failure))
      return Promise.reject(this.failure);
    if (this.kept.some(t => t.chatId === pullRequest.chatId && t.url === pullRequest.url))
      return Promise.resolve(false);
    this.kept.push(pullRequest);
    this.teammates.push(teammateId);
    return Promise.resolve(true);
  }
}

class PublishedEvents implements IEventSink {
  public readonly events: Event[] = [];

  public publish(event: Event): void {
    this.events.push(event);
  }
}

@TestClass
export class CreatedPullRequestsTests {
  private static readonly ANSWER: string = JSON.stringify({
    reference: { host: "git-github", owner: "noldova-com", repository: "app", number: 7 },
    url: "https://github.com/noldova-com/app/pull/7",
    changes: { additions: 3, deletions: 1, changedFiles: 2, headBranch: "feature", baseBranch: "main", headCommit: "a".repeat(40) }
  });

  @TestMethod
  public async keepsThePullRequestForTheChatOnceAndTellsTheWindowsAboutANewOne(): Promise<void> {
    const store = new KeptPullRequests();
    const events = new PublishedEvents();
    const log = new RecordingLog();
    const keeper = new CreatedPullRequests(store, events, log, CreatedPullRequestsTests.at);
    const result = new ToolResult([ToolContent.fromText(CreatedPullRequestsTests.ANSWER, "https://github.com")]);

    await keeper.keepAsync("c1", "t1", result);
    await keeper.keepAsync("c1", "t1", result);

    Assert.areEqual(JSON.stringify([{ chatId: "c1", host: "github.com", path: "noldova-com/app", number: 7, branch: "feature",
      url: "https://github.com/noldova-com/app/pull/7", createdAt: "2026-12-11T08:00:00.000Z" }]), JSON.stringify(store.kept.map(t => t.toJson())));
    Assert.areEqual([EventName.PullRequestCreated, EventName.TeammatePullRequestsChanged, EventName.TeammatePullRequestsChanged].join(),
      events.events.map(t => t.name).join());
    Assert.areEqual(JSON.stringify(store.kept[0]?.toJson()), JSON.stringify(events.events[0]?.payload));
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async writesAnAnswerItCantReadOrADatabaseFailureToTheLogAndKeepsNothing(): Promise<void> {
    const store = new KeptPullRequests();
    const events = new PublishedEvents();
    const log = new RecordingLog();
    const keeper = new CreatedPullRequests(store, events, log);
    const invalid = CreatedPullRequestsTests.ANSWER.replace("https://github.com/noldova-com/app/pull/7", "pull 7");

    await keeper.keepAsync("c1", "t1", new ToolResult([]));
    await keeper.keepAsync("c1", "t1", new ToolResult([ToolContent.fromText("{\"url\":\"https://github.com/o/r/pull/1\"}", null)]));
    await keeper.keepAsync("c1", "t1", new ToolResult([ToolContent.fromText(invalid, null)]));
    store.failure = new SqliteFailure("database is locked");
    await keeper.keepAsync("c1", "t1", new ToolResult([ToolContent.fromText(CreatedPullRequestsTests.ANSWER, null)]));

    Assert.areEqual(0, store.kept.length);
    Assert.areEqual(0, events.events.length);
    Assert.areEqual(4, log.lines.length);
    Assert.areEqual(JSON.stringify([
      "The pull request a teammate opened wasn't kept: its answer couldn't be read (The tool's answer has no text.).",
      "The pull request a teammate opened wasn't kept: its answer couldn't be read (The pull request's address pull 7 isn't a URL.).",
      "The pull request https://github.com/noldova-com/app/pull/7 a teammate opened wasn't kept: database is locked"
    ]), JSON.stringify([log.lines[0], log.lines[2], log.lines[3]]));
    Assert.isTrue(log.lines[1]?.startsWith("The pull request a teammate opened wasn't kept: its answer couldn't be read (") ?? false);
  }

  @TestMethod
  public async passesOnAFailureThatIsntAnUnreadAnswerOrTheDatabases(): Promise<void> {
    const store = new KeptPullRequests();
    const log = new RecordingLog();
    const keeper = new CreatedPullRequests(store, new PublishedEvents(), log);
    store.failure = new TypeError("recordPullRequestAsync is not a function");

    await Assert.throwsAsync(() => keeper.keepAsync("c1", "t1", new ToolResult([ToolContent.fromText(CreatedPullRequestsTests.ANSWER, null)])), TypeError);
    const stopped = new CreatedPullRequests(new KeptPullRequests(), new PublishedEvents(), log, CreatedPullRequestsTests.stoppedClock);
    await Assert.throwsAsync(() => stopped.keepAsync("c1", "t1", new ToolResult([ToolContent.fromText(CreatedPullRequestsTests.ANSWER, null)])), TypeError);
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async keepsWhatASessionsPullRequestToolOpenedForItsChatAndNothingFromAFailedCall(): Promise<void> {
    const store = new KeptPullRequests();
    const log = new RecordingLog();
    const context = new RegistryToolsContext("teamrun", new RecordingLog(), []);
    const tool = RecordingTool.inTurn([new ToolResult([ToolContent.fromText(CreatedPullRequestsTests.ANSWER, null)]),
      new ToolFailure(ToolFailureCode.Unavailable, "A pull request is already open.", null, [])]);
    const name = PullRequestToolDescriptor.toolName;
    context.registry.register("git-github", new ToolDescriptor(new PullRequestToolDescriptor(), [name]), tool, [name], new RecordingLog());
    const keeper = new AwaitedCreatedPullRequests(store, new PublishedEvents(), log);
    const sessions = new RuntimeToolSessions(context, [], null, null, undefined, undefined, keeper);
    const session = sessions.open("c2/t1", "c2", "t1", "/work/app", "p1", "Ada", () => undefined);

    await session.callToolAsync(name, { title: "Change" }, new AbortController().signal);
    await session.callToolAsync(name, { title: "Change" }, new AbortController().signal);
    await Promise.all(keeper.keeping);
    session.end();

    Assert.areEqual(["c2#7"].join(), store.kept.map(t => `${t.chatId}#${t.number}`).join());
    Assert.areEqual("t1", store.teammates.join());
    Assert.areEqual(1, keeper.keeping.length);
    Assert.areEqual(0, log.lines.length);
  }

  private static at(): Date {
    return new Date("2026-12-11T08:00:00.000Z");
  }

  private static stoppedClock(): Date {
    throw new TypeError("The clock stopped.");
  }
}
