/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { HostReference, HostReferenceList, PullRequestFollow } from "@noldova/git.hosting.protocol";
import { EventName } from "@noldova/teamrun.protocol";

import { LivePullRequests } from "../../../src/app/services/live-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("LivePullRequests", () => {
  const method = "git-github.followPullRequests";
  const liveEvent = "git-github.livePullRequestsChanged";
  const changedEvent = "git-github.pullRequestsChanged";
  const seven = new HostReference("git-github", "noldova-com", "app", 7);
  const eight = new HostReference("git-github", "noldova-com", "app", 8);
  let context: FakeWindowPartContext;
  let live: readonly HostReference[];
  let told: string[];
  let liveChanges: number;
  let pullRequests: LivePullRequests;

  const listOf = (...references: readonly HostReference[]): JsonValue => new HostReferenceList(references).toJson();
  const numbersOf = (references: readonly HostReference[]): string => references.map(t => t.number).join(" ");
  const asked = (): readonly string[] => context.requests.filter(t => t.method === method)
    .map(t => numbersOf(PullRequestFollow.fromJson(t.parameters).references));
  const liveNumbers = (): string => numbersOf([seven, eight].filter(t => pullRequests.isLive(t)));

  beforeEach(() => {
    live = [];
    told = [];
    liveChanges = 0;
    context = new FakeWindowPartContext().answerModule(method, () => listOf(...live));
    context.activeDependencies.add("git-github");
    pullRequests = new LivePullRequests(context, t => told.push(numbersOf([seven, eight].filter(u => t(u)))), () => liveChanges++);
  });

  afterEach(() => {
    pullRequests.stop();
  });

  it("follows the pull requests it is shown, one list after the other under one name, and sends the same list once", async () => {
    pullRequests.show([]);
    pullRequests.show([seven]);
    await Wait.until(() => expect(asked()).toEqual(["7"]));
    pullRequests.show([seven]);
    pullRequests.show([seven, eight]);
    pullRequests.show([eight, seven]);
    await Wait.until(() => expect(asked()).toEqual(["7", "8 7"]));

    pullRequests.show([]);
    await Wait.until(() => expect(asked()).toEqual(["7", "8 7", ""]));
    expect(new Set(context.requests.map(t => PullRequestFollow.fromJson(t.parameters).follower))).toEqual(new Set(["teamrun"]));
  });

  it("sends at most as many as one list may hold", async () => {
    pullRequests.show(Array.from({ length: 501 }, (_, t) => new HostReference("git-github", "noldova-com", "app", t + 1)));

    await Wait.until(() => expect(asked()[0]?.split(" ")).toHaveLength(500));
  });

  it("knows which are live from the answer and from each event, in any case of their letters", async () => {
    live = [seven];
    pullRequests.show([seven, eight]);
    await Wait.until(() => expect(liveNumbers()).toBe("7"));

    const before = liveChanges;
    context.emitModule(liveEvent, listOf(new HostReference("git-github", "Noldova-com", "App", 8)));
    expect([liveNumbers(), liveChanges]).toEqual(["8", before + 1]);
  });

  it("tells of a pull request that changed, and of one that is live already when it is added, since its events went to others until then", async () => {
    live = [seven];
    pullRequests.show([seven]);
    await Wait.until(() => expect(told).toEqual(["7"]));
    context.emitModule(changedEvent, listOf(new HostReference("git-github", "Noldova-com", "app", 7)));
    context.emitModule(changedEvent, listOf());
    expect(told).toEqual(["7", "7"]);

    live = [seven, eight];
    pullRequests.show([eight, seven]);
    await Wait.until(() => expect(told).toEqual(["7", "7", "8"]));
  });

  it("follows again when the runtime comes back or the GitHub module starts, and counts none as live until then", async () => {
    context.emit(EventName.StateResyncRequested, null);
    live = [seven];
    pullRequests.show([seven]);
    await Wait.until(() => expect(liveNumbers()).toBe("7"));
    expect(asked()).toEqual(["7"]);

    context.emit(EventName.StateResyncRequested, null);
    expect(liveNumbers()).toBe("");
    await Wait.until(() => expect([asked(), liveNumbers(), told]).toEqual([["7", "7"], "7", ["7", "7"]]));

    context.changeDependency("git", true);
    context.changeDependency("git-github", false);
    pullRequests.show([eight, seven]);
    expect(liveNumbers()).toBe("");
    context.changeDependency("git-github", true);
    await Wait.until(() => expect(asked()).toEqual(["7", "7", "8 7"]));
  });

  it("logs a list it can't send or an answer it can't read, counts none as live, and sends the list again when it is next shown", async () => {
    const answers: readonly (() => JsonValue)[] = [
      () => {
        throw PullRequestSamples.failure("offline");
      },
      () => ({ references: "none" }),
      () => ({ references: [], more: true })
    ];
    context.emitModule(liveEvent, listOf(seven));
    for (const [index, answer] of answers.entries()) {
      context.answerModule(method, answer);
      pullRequests.show([seven]);
      await Wait.until(() => expect(context.lines).toHaveLength(index + 1));
      expect(liveNumbers()).toBe("");
    }
    expect(context.lines[0]).toBe("Couldn't follow the open pull requests live, so they are read on a timer: offline");

    context.answerModule(method, () => listOf(seven));
    pullRequests.show([seven]);
    await Wait.until(() => expect(liveNumbers()).toBe("7"));
    expect(asked()).toEqual(["7", "7", "7", "7"]);
  });

  it("sends the newest list once an older one has failed, and doesn't send it twice", async () => {
    const held = new DeferredResponse();
    context.answerModule(method, () => held.promise);
    pullRequests.show([seven]);
    await Wait.until(() => expect(asked()).toEqual(["7"]));
    pullRequests.show([eight]);
    context.answerModule(method, () => listOf(eight));
    held.reject(PullRequestSamples.failure("offline"));
    await Wait.until(() => expect(liveNumbers()).toBe("8"));

    pullRequests.show([eight]);
    pullRequests.show([seven]);
    await Wait.until(() => expect(asked()).toEqual(["7", "8", "7"]));
  });

  it("passes on a failure that isn't a request's", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule(method, () => Promise.reject(new TypeError("followPullRequests is not a function")));
      pullRequests.show([seven]);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect(context.lines).toEqual([]);
    }
    finally {
      context.answerModule(method, () => listOf());
      failures.stop();
    }
  });

  it("lets go of all of them once it stops, and hears nothing more", async () => {
    pullRequests.show([seven]);
    await Wait.until(() => expect(asked()).toEqual(["7"]));
    pullRequests.stop();
    await Wait.until(() => expect(asked()).toEqual(["7", ""]));

    context.emitModule(changedEvent, listOf(seven));
    context.changeDependency("git-github", true);
    expect([told, context.events, asked()]).toEqual([[], [], ["7", ""]]);
  });
});
