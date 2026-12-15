/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, DeviceCode, HostingNames, HostPullRequestHead, HostPullRequestHeads, HostReference, HostSignIn, ReferenceState,
  RepositoryQuery } from "@noldova/git.hosting.protocol";
import { EventName, MessageStatus, MethodName, PullRequestsMatch, PullRequestsMatchParams, PushedRepository, PushedRepositoryList } from "@noldova/teamrun.protocol";

import { EngineResync } from "../../../src/app/services/engine-resync";
import { PushedPullRequests } from "../../../src/app/services/pushed-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PushedPullRequests", () => {
  const heads = "git-github.readPullRequestHeads";
  const branch = "git-github.readBranchPullRequest";
  const app = new PushedRepository("github.com", "noldova-com/app");
  const site = new PushedRepository("github.com", "noldova-com/site");
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let pushed: PushedPullRequests;
  let repositories: readonly PushedRepository[];
  let failure: Error | null;
  let answer: HostPullRequestHeads;
  let sent: PullRequestsMatchParams[];

  const headOf = (number: number, name: string): HostPullRequestHead => new HostPullRequestHead(new HostReference("git-github", "noldova-com", "app", number),
    `Change ${number}`, `https://github.com/noldova-com/app/pull/${number}`, name, "main");
  const signIn = (value: HostSignIn): void => context.emitModule("git-github.signInChanged", value.toJson());

  beforeEach(() => {
    repositories = [app];
    failure = null;
    sent = [];
    answer = new HostPullRequestHeads([headOf(1, "one"), headOf(2, "two")], false);
    timer = new ManualPullRequestTimer();
    context = new FakeWindowPartContext()
      .answer(MethodName.PushedRepositoryList, () => new PushedRepositoryList(repositories).toJson())
      .answer(MethodName.PullRequestsMatch, (parameters: JsonValue) => {
        const match = PullRequestsMatchParams.fromJson(parameters);
        sent.push(match);
        return new PullRequestsMatch(match.pullRequests.length > 2 ? ["late", "merged", "gone"] : []).toJson();
      })
      .answerModule(heads, () => {
        if (!Object.isNull(failure))
          throw failure;
        return answer.toJson();
      })
      .answerModule(branch, (parameters: JsonValue) => {
        const asked = BranchQuery.fromJson(parameters).branch;
        return (asked === "gone" ? new BranchPullRequest(null, [])
          : new BranchPullRequest(PullRequestSamples.item("app", asked === "late" ? 300 : 4, asked === "late" ? ReferenceState.Draft : ReferenceState.Merged), [])).toJson();
      });
    context.activeDependencies.add("git-github");
    pushed = new PushedPullRequests(context, timer);
  });

  afterEach(() => {
    pushed.stop();
  });

  it("asks each pushed repository's host once at the start and sends what it lists to the engine", async () => {
    repositories = [app, site];

    await pushed.startAsync();

    await Wait.until(() => expect(sent.map(t => `${t.path} ${t.pullRequests.map(p => `${p.number}:${p.branch}`).join("+")}`))
      .toEqual(["noldova-com/app 1:one+2:two", "noldova-com/site 1:one+2:two"]));
    expect(context.requests.filter(t => t.method === heads).map(t => RepositoryQuery.fromJson(t.parameters).path)).toEqual(["noldova-com/app", "noldova-com/site"]);
    expect(context.requestCount(branch)).toBe(0);
  });

  it("asks by branch for the pushes left when the host has more than it listed, and sends only the open ones, then waits half an hour after a reply but not after a push", async () => {
    answer = new HostPullRequestHeads(Array.from({ length: 100 }, (_, index) => headOf(index + 1, `b${index + 1}`)), true);

    await pushed.startAsync();

    await Wait.until(() => expect(sent.length).toBe(2));
    expect(sent[1]?.pullRequests.map(t => `${t.number}:${t.branch}`)).toEqual(["300:late"]);
    expect(context.requestCount(branch)).toBe(3);
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.waits).toEqual([1_800_000]);
    });
    context.emit(EventName.BranchPushed, app.toJson());
    expect(timer.pending).toBe(0);
    await Wait.until(() => expect(sent.length).toBe(4));
    expect([context.requestCount(heads), timer.waits]).toEqual([2, [1_800_000]]);
  });

  it("asks once more when pushes come while it asks, no sooner than five minutes after a reply, and at once after a push", async () => {
    await pushed.startAsync();
    context.emit(EventName.BranchPushed, app.toJson());
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(sent.length).toBe(2));

    timer.time += 60_000;
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.waits).toEqual([240_000]);
    });
    context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m2"));
    expect(timer.waits).toEqual([240_000]);
    timer.fire();
    await Wait.until(() => expect(sent.length).toBe(3));
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m3"));
      expect(timer.pending).toBe(1);
    });
    context.emit(EventName.BranchPushed, app.toJson());
    expect(timer.pending).toBe(0);
    await Wait.until(() => expect(sent.length).toBe(4));
  });

  it("asks again after a sign-in, when the module starts and when the engine comes back", async () => {
    answer = HostPullRequestHeads.signedOut();
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(heads)).toBe(1));
    expect(sent).toEqual([]);

    answer = new HostPullRequestHeads([headOf(1, "one")], false);
    signIn(HostSignIn.signedOut());
    await Wait.until(() => expect(sent.length).toBe(1));
    context.changeDependency("git-github", true);
    context.changeDependency("git", true);
    await Wait.until(() => expect(sent.length).toBe(2));
    EngineResync.request(context);
    await Wait.until(() => expect(sent.length).toBe(3));
  });

  it("asks nothing without the GitHub module", async () => {
    context.activeDependencies.delete("git-github");

    await pushed.startAsync();
    context.emit(EventName.BranchPushed, app.toJson());

    expect(context.requests).toEqual([]);
  });

  it("says why a read failed and waits twice as long after each failure, or until the host's limit ends", async () => {
    failure = PullRequestSamples.failure("offline");
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([120_000]));
    expect(context.lines).toContain("Couldn't read the open pull requests of noldova-com/app for the pushed branches: offline");

    failure = new RuntimeRequestException(FailureCode.Internal, "limited", { [HostingNames.rateLimitedUntilDetail]: timer.time + 900_000 });
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([120_000, 900_000]));
    context.emit(EventName.BranchPushed, app.toJson());
    expect(timer.waits).toEqual([120_000, 900_000, 900_000]);

    failure = null;
    timer.time += 900_000;
    timer.fire();
    await Wait.until(() => expect(sent.length).toBe(1));
  });

  it("sends nothing more when none of the pushes left has an open pull request", async () => {
    answer = new HostPullRequestHeads([headOf(1, "one"), headOf(2, "two"), headOf(3, "three")], true);
    context.answerModule(branch, () => new BranchPullRequest(null, []).toJson());

    await pushed.startAsync();

    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.waits).toEqual([1_800_000]);
    });
    expect([context.requestCount(branch), sent.length]).toEqual([3, 1]);
  });

  it("asks again later when the host's answer can't be read", async () => {
    context.answerModule(heads, () => ({}));

    await pushed.startAsync();

    await Wait.until(() => expect(timer.waits).toEqual([120_000]));
    expect(context.lines.some(t => t.startsWith("Couldn't read the open pull requests of noldova-com/app for the pushed branches: "))).toBe(true);
    expect(sent.length).toBe(0);
  });

  it("asks nothing for a reply that goes on or a sign-in that still waits", async () => {
    await pushed.startAsync();
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.pending).toBe(1);
    });
    timer.fire();
    await Wait.until(() => expect(sent.length).toBe(2));

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson());
    signIn(HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device", Date.parse("2026-11-20T10:00:00.000Z"))));

    expect([timer.pending, context.requestCount(heads)]).toEqual([0, 2]);
  });

  it("says why the pushed repositories couldn't be read", async () => {
    context.answer(MethodName.PushedRepositoryList, () => {
      throw PullRequestSamples.failure("closed");
    });

    await pushed.startAsync();

    expect(context.lines).toContain("Couldn't read the repositories teammates pushed to: closed");
  });

  it("lets a fault of its own through", async () => {
    const rejections = UnhandledRejections.catch();
    context.answerModule(heads, () => PullRequestSamples.fault());

    await pushed.startAsync();

    await Wait.until(() => expect(rejections.reasons.length).toBe(1));
    rejections.stop();
    context.answer(MethodName.PushedRepositoryList, () => PullRequestSamples.fault());
    await expect(pushed.startAsync()).rejects.toThrow(TypeError);
  });

  it("stops waiting and reading once it is let go", async () => {
    failure = PullRequestSamples.failure("offline");
    await pushed.startAsync();
    await Wait.until(() => expect(timer.pending).toBe(1));

    pushed.stop();
    context.emit(EventName.BranchPushed, app.toJson());

    expect(timer.pending).toBe(0);
    expect(context.requestCount(heads)).toBe(1);
  });

  it("waits for nothing when it is let go while it asks", async () => {
    const asked = new DeferredResponse();
    context.answerModule(heads, () => asked.promise);
    await pushed.startAsync();

    pushed.stop();
    asked.reject(PullRequestSamples.failure("offline"));

    await Wait.until(() => expect(context.lines).toContain("Couldn't read the open pull requests of noldova-com/app for the pushed branches: offline"));
    expect(timer.waits).toEqual([]);
  });
});
