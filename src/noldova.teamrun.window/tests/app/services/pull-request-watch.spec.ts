/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, DeviceCode, HostAccount, HostCheck, HostingNames, HostPullRequestBatch, HostPullRequestBatchEntry,
  HostReference, HostReferenceList, HostSignIn, PullRequestBatchQuery, PullRequestFollow,
  PullRequestReadFailure, ReferenceState } from "@noldova/git.hosting.protocol";
import type { JsonValue } from "@noldova/context.json";
import { MethodName, MissingPullRequests, PullRequestsOpenParams } from "@noldova/teamrun.protocol";

import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UndecidedBranchPullRequest } from "../../fixtures/undecided-branch-pull-request.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PullRequestWatch", () => {
  const method = "git-github.readBranchPullRequest";
  const feature = new PullRequestBranch("github.example.com", "noldova-com/app", "feature");
  const other = new PullRequestBranch("github.example.com", "noldova-com/site", "fix");
  const third = new PullRequestBranch("github.example.com", "noldova-com/app", "next");
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let watch: PullRequestWatch;
  let state: ReferenceState;
  let checks: readonly HostCheck[];
  let failure: RuntimeRequestException | null;

  const branchesRead = (): readonly string[] => context.requests.filter(t => t.method === method).map(t => BranchQuery.fromJson(t.parameters).branch);

  beforeEach(() => {
    state = ReferenceState.Open;
    checks = [new HostCheck("build", CheckState.Succeeded, null)];
    failure = null;
    timer = new ManualPullRequestTimer();
    context = new FakeWindowPartContext().answerModule(method, (parameters: JsonValue) => {
      if (!Object.isNull(failure))
        throw failure;
      return BranchQuery.fromJson(parameters).branch === "feature" ? new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson()
        : new BranchPullRequest(null, []).toJson();
    });
    watch = new PullRequestWatch(context, timer);
  });

  afterEach(() => {
    watch.stop();
  });

  it("reads a branch once for every chat that follows it and asks for the pull request's own head, not the folder's", async () => {
    const first = watch.follow(feature);
    const second = watch.follow(feature);

    await Wait.until(() => expect(first()?.pullRequest?.item.title).toBe("Change 7"));
    expect(second()).toBe(first());
    expect(branchesRead()).toEqual(["feature"]);
    expect(context.requests[0]?.parameters).toEqual(new BranchQuery("github.example.com", "noldova-com/app", "feature", null).toJson());
  });

  it("reads again sooner while checks run, less often when open, rarely once merged, and slower when the window isn't focused", async () => {
    checks = [new HostCheck("build", CheckState.Running, null)];
    watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([60_000]));

    checks = [new HostCheck("build", CheckState.Succeeded, null)];
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([60_000, 180_000]));

    state = ReferenceState.Merged;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([60_000, 180_000, 1_800_000]));

    state = ReferenceState.Open;
    timer.focused = false;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([60_000, 180_000, 1_800_000, 720_000]));
    expect(context.requestCount(method)).toBe(4);
  });

  it("tells the engine at each read which pull requests it sees open, each as soon as it is read, and which were merged, also after a failure", async () => {
    const sights = [7, 5].map(t => new PullRequestsOpenParams("github.example.com", "noldova-com/app", [t], false).toJson());
    const merge = { url: "https://github.com/noldova-com/app/pull/7", title: "Change 7", mergedAt: new Date(8).toISOString(), sightings: null };
    const unread = "Couldn't read which pull requests of noldova-com/app were merged: offline";
    context.answerModule("git-github.readReference", t => PullRequestSamples.item("app", HostReference.fromJson(t).number,
      state === ReferenceState.Open ? ReferenceState.Draft : ReferenceState.Closed).toJson()).fail(MethodName.PullRequestsOpen, "offline");
    watch.follow(feature, 5);
    await Wait.until(() => expect(context.lines).toEqual([unread, unread]));
    context.answer(MethodName.PullRequestsOpen, () => new MissingPullRequests([], null, 0).toJson());
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(2));
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(3));
    expect([context.allParametersOf(MethodName.PullRequestsOpen), context.count(MethodName.PullRequestEnd)]).toEqual([[...sights, ...sights, ...sights], 0]);

    state = ReferenceState.Merged;
    context.fail(MethodName.PullRequestEnd, "offline");
    timer.fire();
    await Wait.until(() => expect(context.lines).toEqual([unread, unread, unread]));
    context.answer(MethodName.PullRequestEnd, () => null);
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(5));

    expect([context.allParametersOf(MethodName.PullRequestEnd), context.count(MethodName.PullRequestsOpen)]).toEqual([[merge, merge], 6]);
  });

  it("tells the engine of each fresh answer before the next one comes, also when nobody follows the branch any more, and nothing once it stopped", async () => {
    const asked = new DeferredResponse();
    const told = (): readonly (readonly number[])[] =>
      context.allParametersOf(MethodName.PullRequestsOpen).map(t => PullRequestsOpenParams.fromJson(t).numbers);
    context.answerModule("git-github.readReference", () => asked.promise);
    watch.follow(feature, 5);
    await Wait.until(() => expect(context.requestCount("git-github.readReference")).toBe(1));
    expect(told()).toEqual([[7]]);

    watch.unfollow(feature, 5);
    asked.resolve(PullRequestSamples.item("app", 5, ReferenceState.Open).toJson());
    await Wait.until(() => expect(told()).toEqual([[7], [5]]));

    const late = new DeferredResponse();
    context.answerModule(method, () => late.promise);
    const reads = context.requestCount(method);
    watch.follow(other);
    await Wait.until(() => expect(context.requestCount(method)).toBe(reads + 1));
    watch.stop();
    late.resolve(new BranchPullRequest(PullRequestSamples.item("app", 8, ReferenceState.Open), []).toJson());
    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 9, ReferenceState.Open), []).toJson());
    watch = new PullRequestWatch(context, timer);
    watch.follow(third);
    await Wait.until(() => expect(told()).toContainEqual([9]));
    expect(told()).toEqual([[7], [5], [9]]);
  });

  it("doesn't tell the engine of an answer it only keeps because a read failed", async () => {
    context.answerModule("git-github.readReference", () => PullRequestSamples.item("app", 5, ReferenceState.Open).toJson());
    const read = watch.follow(feature, 5);
    await Wait.until(() => expect(timer.waits).toHaveLength(1));

    failure = PullRequestSamples.failure("offline");
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(2));
    context.answerModule(method, () => new BranchPullRequest(null, []).toJson()).answerModule("git-github.readReference", () => {
      throw PullRequestSamples.failure("offline");
    });
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(3));

    expect(read()?.others.map(t => t.item.reference.number)).toEqual([5]);
    expect(context.count(MethodName.PullRequestsOpen)).toBe(2);
  });

  it("reads a pull request the branch doesn't answer by its number, once for all who follow it, and keeps both when that read fails", async () => {
    const referenceMethod = "git-github.readReference";
    const asked: JsonValue[] = [];
    let isFailing = false;
    context.answerModule(referenceMethod, t => {
      asked.push(t);
      if (isFailing)
        throw PullRequestSamples.failure("offline");
      return PullRequestSamples.item("app", 5, ReferenceState.Open).toJson();
    });
    const read = watch.follow(feature, 7);
    await Wait.until(() => expect(read()?.numbered(7)?.item.title).toBe("Change 7"));
    expect([read()?.numbered(5), asked]).toEqual([null, []]);

    watch.follow(feature, 5);
    watch.follow(feature, 5);
    await Wait.until(() => expect(read()?.numbered(5)?.item.title).toBe("Change 5"));
    expect([read()?.pullRequest?.item.reference.number, read()?.numbered(5)?.reviewDecision]).toEqual([7, null]);
    expect(asked).toEqual([new HostReference("git-github", "noldova-com", "app", 5, undefined, "github.example.com").toJson()]);

    isFailing = true;
    watch.readAll();
    await Wait.until(() => expect(read()?.unreadOf(5)).toBe("Couldn't read noldova-com/app #5: offline"));
    expect([read()?.failure, ...[7, 5].map(t => read()?.numbered(t)?.item.reference.number)]).toEqual([null, 7, 5]);

    isFailing = false;
    watch.unfollow(feature, 5);
    watch.readAll();
    await Wait.until(() => expect(read()?.unreadOf(5)).toBeNull());
    expect(asked).toHaveLength(3);
    watch.unfollow(feature, 5);
    watch.readAll();
    await Wait.until(() => expect(read()?.numbered(5)).toBeNull());
    expect(asked).toHaveLength(3);
    watch.unfollow(feature, 5);
    const asks = context.requestCount(method);
    watch.readAll();
    expect(context.requestCount(method)).toBe(asks);
  });

  it("keeps each number's own answer when another number's read fails or finds nothing, and holds the rest while the rate limit lasts", async () => {
    const answers = new Map<number, () => JsonValue>([[5, () => PullRequestSamples.item("app", 5, ReferenceState.Open).toJson()],
      [6, () => PullRequestSamples.item("app", 6, ReferenceState.Open).toJson()]]);
    context.answerModule("git-github.readReference", t => (answers.get(HostReference.fromJson(t).number) as () => JsonValue)());
    const read = watch.follow(feature, 5);
    watch.follow(feature, 6);
    await Wait.until(() => expect([5, 6].map(t => read()?.numbered(t)?.item.title)).toEqual(["Change 5", "Change 6"]));

    answers.set(5, () => {
      throw PullRequestSamples.failure("offline");
    });
    answers.set(6, () => PullRequestSamples.item("app", 6, ReferenceState.Merged).toJson());
    watch.readAll();
    await Wait.until(() => expect(read()?.numbered(6)?.item.state).toBe(ReferenceState.Merged));
    expect([read()?.numbered(5)?.item.title, read()?.unreadOf(5), read()?.unreadOf(6), read()?.failure])
      .toEqual(["Change 5", "Couldn't read noldova-com/app #5: offline", null, null]);

    answers.set(6, () => null);
    answers.set(5, () => {
      throw new RuntimeRequestException("Unavailable", "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: timer.time + 60_000 });
    });
    const asksOf = (): number => context.requestCount(method) + context.requestCount("git-github.readReference");
    const asks = asksOf();
    watch.readAll();
    await Wait.until(() => expect(read()?.unreadOf(5)).toBe("Couldn't read noldova-com/app #5: The rate limit is used up."));
    expect([asksOf() - asks, read()?.numbered(6)?.item.state]).toEqual([2, ReferenceState.Merged]);
  });

  it("keeps the title but not the checks and review of a branch's former pull request once a newer one takes the branch", async () => {
    checks = [new HostCheck("build", CheckState.Failed, null)];
    context.answerModule("git-github.readReference", () => null);
    const read = watch.follow(feature, 7);
    await Wait.until(() => expect(read()?.numbered(7)?.isFailing).toBe(true));

    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 8, ReferenceState.Open), checks).toJson());
    watch.readAll();
    await Wait.until(() => expect(read()?.pullRequest?.item.reference.number).toBe(8));
    const kept = read()?.numbered(7);
    expect([kept?.item.title, kept?.checksState, kept?.reviewDecision, kept?.isFailing]).toEqual(["Change 7", null, null, false]);
  });

  it("reads a branch with no pull request every five minutes", async () => {
    watch.follow(other);

    await Wait.until(() => expect(timer.waits).toEqual([300_000]));
  });

  it("keeps the last pull request on a failed read and waits twice as long after each failure, up to half an hour", async () => {
    const read = watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000]));

    failure = PullRequestSamples.failure("offline");
    timer.fire();
    await Wait.until(() => expect(read()?.failure).toBe("Couldn't read the pull request of noldova-com/app feature: offline"));
    expect(read()?.pullRequest?.item.title).toBe("Change 7");
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 360_000, 720_000]));
    timer.fire();
    await Wait.until(() => expect(timer.waits.length).toBe(4));
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 360_000, 720_000, 1_440_000, 1_800_000]));

    failure = null;
    timer.fire();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(180_000));
    expect(read()?.failure).toBeNull();
  });

  it("holds every branch until GitHub's rate limit resets once one read finds it used up, sending nothing in the meantime", async () => {
    const signIn = (): void => context.emitModule("git-github.signInChanged", HostSignIn.signedIn(new HostAccount("ada", null, null, ["repo"])).toJson());
    signIn();
    watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 300_000]));
    failure = new RuntimeRequestException("Unavailable", "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: timer.time + 2_400_000 });

    timer.fireFirst();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 300_000, 2_400_000, 2_400_000]));
    const held = watch.follow(third);
    signIn();
    expect(context.requestCount(method)).toBe(3);
    expect(held()?.failure).toBe("Couldn't read the pull request of noldova-com/app next: The rate limit is used up.");

    failure = null;
    timer.time += 2_400_000;
    timer.fire();
    await Wait.until(() => expect(context.requestCount(method)).toBe(6));
    await Wait.until(() => expect(held()?.failure).toBeNull());
  });

  it("shares about 600 requests an hour among all pull requests, so many are read less often and a few as often as usual", async () => {
    const branches = Array.from({ length: 30 }, (_, t) => new PullRequestBranch("github.example.com", "noldova-com/app", `feature-${t}`));
    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    for (const branch of branches)
      watch.follow(branch);
    await Wait.until(() => expect(timer.waits).toEqual(branches.map(() => 720_000)));

    for (const branch of branches.slice(3))
      watch.unfollow(branch);
    await Wait.until(() => expect(timer.waits.slice(30)).toEqual([180_000, 180_000, 180_000]));
    timer.time += 180_000;
    timer.fire();
    await Wait.until(() => expect(timer.waits.slice(33)).toEqual([180_000, 180_000, 180_000]));
    expect(context.requestCount(method)).toBe(33);
  });

  it("reads those left soon when fewer are followed and they are past their new due time, but not when the others are followed again meanwhile", async () => {
    const branches = Array.from({ length: 30 }, (_, t) => new PullRequestBranch("github.example.com", "noldova-com/app", `feature-${t}`));
    const [first] = branches;
    if (Object.isUndefined(first))
      throw new Error("No branch.");
    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    for (const branch of branches)
      watch.follow(branch);
    await Wait.until(() => expect(timer.pending).toBe(30));

    timer.time += 300_000;
    for (const branch of branches)
      watch.unfollow(branch);
    watch.follow(first);
    await Wait.until(() => expect(timer.waits.slice(30)).toEqual([420_000, 5_000]));
    for (const branch of branches.slice(1))
      watch.follow(branch);
    timer.time += 5_000;
    timer.fireFirst();
    expect([timer.waits.at(-1), context.requestCount(method)]).toEqual([415_000, 30]);

    for (const branch of branches.slice(1))
      watch.unfollow(branch);
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(5_000));
    timer.time += 5_000;
    timer.fire();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(180_000));
    expect(context.requestCount(method)).toBe(31);
  });

  it("reads a branch followed again at once when its last read failed, and keeps showing the pull request it had", async () => {
    watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000]));
    failure = PullRequestSamples.failure("offline");
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 360_000]));
    watch.unfollow(feature);
    failure = null;

    const read = watch.follow(feature);
    expect([context.requestCount(method), read()?.pullRequest?.item.title]).toEqual([3, "Change 7"]);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 360_000, 180_000]));
    expect(read()?.failure).toBeNull();
    watch.unfollow(feature);
    watch.follow(feature);
    expect(context.requestCount(method)).toBe(3);
  });

  it("counts running checks and pull requests read by their number in what they share", async () => {
    checks = [new HostCheck("build", CheckState.Running, null)];
    context.answerModule("git-github.readReference", t => PullRequestSamples.item("app", HostReference.fromJson(t).number, ReferenceState.Open).toJson());
    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    watch.follow(feature, 5);
    watch.follow(third, 5);

    await Wait.until(() => expect(timer.waits).toEqual([60_000, 72_000]));
  });

  it("reads a branch someone looks at once its answer is over a minute old, and has the others wait for the requests that takes", async () => {
    watch.readRecent(feature);
    watch.follow(feature);
    watch.follow(other);
    watch.readRecent(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 300_000]));
    timer.time += 60_000;
    watch.readRecent(feature);
    expect(context.requestCount(method)).toBe(2);

    timer.time += 1_000;
    watch.readRecent(feature);
    watch.readRecent(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 300_000, 263_000, 180_000]));
    expect(branchesRead().slice(2)).toEqual(["feature"]);
    watch.readRecent(feature);
    expect(context.requestCount(method)).toBe(3);
  });

  it("reads at most 120 requests ahead for someone who looks, and none while GitHub's rate limit lasts", async () => {
    const branches = Array.from({ length: 31 }, (_, t) => new PullRequestBranch("github.example.com", "noldova-com/app", `feature-${t}`));
    context.answerModule(method, () => {
      if (!Object.isNull(failure))
        throw failure;
      return new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson();
    });
    for (const branch of branches)
      watch.follow(branch);
    await Wait.until(() => expect(timer.pending).toBe(31));
    timer.time += 61_000;
    for (const branch of branches)
      watch.readRecent(branch);
    await Wait.until(() => expect(timer.pending).toBe(31));
    expect(context.requestCount(method)).toBe(61);

    failure = new RuntimeRequestException("Unavailable", "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: timer.time + 3_600_000 });
    timer.fireFirst();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(3_600_000));
    timer.time += 1_800_000;
    for (const branch of branches)
      watch.readRecent(branch);
    expect(context.requestCount(method)).toBe(62);
  });

  it("reads nothing while the window is hidden, and once it shows what became due, was asked for or was newly followed", async () => {
    const read = watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect(timer.pending).toBe(2));

    timer.hidden = true;
    timer.fireFirst();
    const added = watch.follow(third);
    expect([context.requestCount(method), timer.pending, read()?.pullRequest?.item.title, added()]).toEqual([2, 1, "Change 7", null]);

    timer.show();
    await Wait.until(() => expect(timer.pending).toBe(3));
    expect(branchesRead().slice(2)).toEqual(["feature", "next"]);
    timer.show();
    expect(context.requestCount(method)).toBe(4);

    timer.hidden = true;
    context.emitModule("git-github.signInChanged", HostSignIn.signedOut().toJson());
    expect([context.requestCount(method), timer.pending]).toEqual([4, 0]);
    timer.show();
    await Wait.until(() => expect(timer.pending).toBe(3));
    expect(context.requestCount(method)).toBe(7);
  });

  it("shows a branch followed again its last answer, reads it only once that is due, and forgets it once it is past due or someone signs in", async () => {
    watch.follow(feature);
    await Wait.until(() => expect(timer.pending).toBe(1));
    watch.unfollow(feature);
    watch.unfollow(feature);
    expect(timer.pending).toBe(0);

    timer.time += 60_000;
    expect(watch.follow(feature)()?.pullRequest?.item.title).toBe("Change 7");
    expect([context.requestCount(method), timer.waits]).toEqual([1, [180_000, 120_000]]);
    watch.unfollow(feature);

    timer.time += 120_000;
    expect(watch.follow(feature)()).toBeNull();
    await Wait.until(() => expect(timer.pending).toBe(1));
    expect(context.requestCount(method)).toBe(2);
    watch.unfollow(feature);

    context.emitModule("git-github.signInChanged", HostSignIn.signedOut().toJson());
    expect(watch.follow(feature)()).toBeNull();
    await Wait.until(() => expect(timer.pending).toBe(1));
    expect(context.requestCount(method)).toBe(3);
  });

  it("drops the past answers of released branches when another is released", async () => {
    watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect(timer.pending).toBe(2));
    watch.unfollow(feature);
    timer.time += 180_000;
    watch.unfollow(other);

    timer.time -= 180_000;
    expect(watch.follow(feature)()).toBeNull();
    expect(watch.follow(other)()?.failure).toBeNull();
    await Wait.until(() => expect(context.requestCount(method)).toBe(3));
  });

  it("shows an answer it can't read as a failed read", async () => {
    context.answerModule(method, () => new UndecidedBranchPullRequest(7, ReferenceState.Open).toJson());
    const read = watch.follow(feature);

    await Wait.until(() => expect(read()?.failure).toContain("reviewDecision"));
    expect(read()?.pullRequest).toBeNull();
  });

  it("passes on a failure that isn't a read's", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule(method, () => Promise.reject(new TypeError("readBranchPullRequest is not a function")));
      const read = watch.follow(feature);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect([read(), timer.pending]).toEqual([null, 0]);
    }
    finally {
      failures.stop();
    }
  });

  it("passes on a failure that isn't a read's when it tells the engine of a merge", async () => {
    const failures = UnhandledRejections.catch();
    try {
      state = ReferenceState.Open;
      const read = watch.follow(feature);
      await Wait.until(() => expect(read()?.pullRequest?.item.state).toBe(ReferenceState.Open));
      state = ReferenceState.Merged;
      context.answer(MethodName.PullRequestEnd, () => PullRequestSamples.fault());
      timer.fire();

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect(read()?.pullRequest?.item.state).toBe(ReferenceState.Merged);
    }
    finally {
      failures.stop();
    }
  });

  it("passes on a failure that isn't a read's when it reads a pull request by its number", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule("git-github.readReference", () => Promise.reject(new TypeError("readReference is not a function")));
      watch.follow(feature, 5);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect(timer.pending).toBe(0);
    }
    finally {
      failures.stop();
    }
  });

  it("reads every branch again on sign-in, not while signing in, and stops once no chat follows", async () => {
    watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect(context.requestCount(method)).toBe(2));

    context.emitModule("git-github.signInChanged", HostSignIn.signedOut().toJson());
    await Wait.until(() => expect(context.requestCount(method)).toBe(4));
    context.emitModule("git-github.signInChanged", HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device",
      Date.parse("2026-11-20T10:00:00.000Z"))).toJson());

    watch.unfollow(feature);
    watch.unfollow(other);
    watch.unfollow(other);
    expect(timer.pending).toBe(0);
    watch.readAll();
    expect(context.requestCount(method)).toBe(4);
  });

  it("keeps a released branch's answer until its next read is due, and reads it again only then", async () => {
    watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000]));
    watch.unfollow(feature);
    watch.readAgain(feature);
    watch.readAll();
    timer.time += 60_000;
    const read = watch.follow(feature);
    expect([read()?.pullRequest?.item.title, timer.waits, timer.pending, context.requestCount(method)]).toEqual(["Change 7", [180_000, 120_000], 1, 1]);

    watch.unfollow(feature);
    timer.time += 120_000;
    expect(watch.follow(feature)()).toBeNull();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 120_000, 180_000]));
    watch.unfollow(feature);
    timer.time += 180_000;
    watch.follow(other);
    await Wait.until(() => expect(timer.pending).toBe(1));
    watch.unfollow(other);
    watch.follow(feature);
    expect(context.requestCount(method)).toBe(4);
  });

  it("forgets the former account's answers, late ones too, when another account signs in, and keeps them for the same one", async () => {
    const signIn = (login: string): void => context.emitModule("git-github.signInChanged",
      HostSignIn.signedIn(new HostAccount(login, null, null, ["repo"])).toJson());
    signIn("ada");
    const read = watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect([read()?.pullRequest?.item.title, timer.pending]).toEqual(["Change 7", 2]));
    watch.unfollow(other);
    failure = PullRequestSamples.failure("offline");
    signIn("ada");
    await Wait.until(() => expect(read()?.failure).toContain("offline"));
    expect(read()?.pullRequest?.item.title).toBe("Change 7");

    const late = new DeferredResponse();
    context.answerModule(method, () => late.promise);
    watch.readAgain(feature);
    context.answerModule(method, () => {
      throw PullRequestSamples.failure("Not Found");
    });
    signIn("bob");
    expect(read()).toBeNull();
    late.resolve(new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    await Wait.until(() => expect(read()?.failure).toBe("Couldn't read the pull request of noldova-com/app feature: Not Found"));
    expect(read()?.pullRequest).toBeNull();
    expect(watch.follow(other)()).toBeNull();
  });

  it("reads at once for another account that signs in during a rate limit, and takes no limit from the former account's late answer", async () => {
    const signIn = (login: string): void => context.emitModule("git-github.signInChanged",
      HostSignIn.signedIn(new HostAccount(login, null, null, ["repo"])).toJson());
    const limited = new RuntimeRequestException("Unavailable", "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: timer.time + 3_600_000 });
    signIn("ada");
    failure = limited;
    const read = watch.follow(feature);
    await Wait.until(() => expect(read()?.failure).toContain("The rate limit is used up."));

    const late = new DeferredResponse();
    context.answerModule(method, () => late.promise);
    signIn("bob");
    signIn("cid");
    context.answerModule(method, (parameters: JsonValue) => new BranchPullRequest(
      PullRequestSamples.item("app", BranchQuery.fromJson(parameters).branch === "feature" ? 7 : 8, state), checks).toJson());
    expect(context.requestCount(method)).toBe(3);
    signIn("ada");
    late.reject(limited);
    await Wait.until(() => expect(read()?.pullRequest?.item.title).toBe("Change 7"));
    const next = watch.follow(third);
    await Wait.until(() => expect([next()?.failure, next()?.pullRequest?.item.title]).toEqual([null, "Change 8"]));
    expect(timer.waits.filter(t => t === 3_600_000)).toEqual([3_600_000]);
  });

  it("reads one branch again when asked, and none that nobody follows", async () => {
    const read = watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect([context.requestCount(method), read()?.failure]).toEqual([2, null]));

    state = ReferenceState.Merged;
    watch.readAgain(third);
    watch.readAgain(feature);
    await Wait.until(() => expect(read()?.pullRequest?.item.state).toBe(ReferenceState.Merged));
    expect(branchesRead()).toEqual(["feature", "fix", "feature"]);
  });

  it("drops a read that ends after no chat follows its branch any more", async () => {
    const answer = new DeferredResponse();
    context.answerModule(method, () => answer.promise);
    const read = watch.follow(feature);
    await Wait.until(() => expect(context.requestCount(method)).toBe(1));

    watch.unfollow(feature);
    answer.resolve(new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    await answer.promise;
    expect([read(), timer.pending]).toEqual([null, 0]);
  });

  it("reads everything on github.com that is due in one request, with all who are past half their wait, and doesn't slow down for many", async () => {
    const branches = Array.from({ length: 30 }, (_, t) => new PullRequestBranch("github.com", "noldova-com/app", `feature-${t}`));
    const states = new Map([["feature-0", CheckState.Running], ["feature-1", CheckState.Succeeded]]);
    PullRequestBatches.serve(context);
    context.answerModule(method, t => new BranchPullRequest(PullRequestSamples.item("app", 7, state),
      [new HostCheck("build", states.get(BranchQuery.fromJson(t).branch) ?? CheckState.Succeeded, null)]).toJson());
    for (const branch of branches)
      watch.follow(branch);
    await Wait.until(() => expect(timer.waits).toEqual([60_000, ...branches.slice(1).map(() => 180_000)]));
    expect(PullRequestBatches.sizes(context)).toEqual([[30, 0]]);

    timer.time += 60_000;
    timer.fireFirst();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(60_000));
    expect(PullRequestBatches.sizes(context)).toEqual([[30, 0], [1, 0]]);
    timer.time += 60_000;
    timer.fireLast();
    await Wait.until(() => expect(timer.pending).toBe(30));
    expect(PullRequestBatches.sizes(context)).toEqual([[30, 0], [1, 0], [30, 0]]);
  });

  it("keeps the pace of github.com and of another host apart", async () => {
    const enterprise = Array.from({ length: 30 }, (_, t) => new PullRequestBranch("github.example.com", "noldova-com/app", `feature-${t}`));
    const cloud = new PullRequestBranch("github.com", "noldova-com/app", "feature");
    PullRequestBatches.serve(context);
    context.answerModule(method, () => new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());
    for (const branch of [cloud, ...enterprise])
      watch.follow(branch);
    await Wait.until(() => expect(timer.pending).toBe(31));
    expect([...timer.waits].sort((a, b) => a - b)).toEqual([180_000, ...enterprise.map(() => 720_000)]);

    timer.time += 61_000;
    watch.readRecent(cloud);
    await Wait.until(() => expect(timer.pending).toBe(31));
    expect([PullRequestBatches.sizes(context), timer.waits.slice(31)]).toEqual([[[1, 0], [1, 0]], [180_000]]);
    for (const branch of enterprise.slice(0, 1))
      watch.readRecent(branch);
    await Wait.until(() => expect(timer.pending).toBe(31));
    expect([PullRequestBatches.sizes(context).length, timer.waits.slice(32)]).toEqual([2, [...enterprise.slice(1).map(() => 683_000), 720_000]]);
    timer.time += 180_000;
    timer.fireLast();
    await Wait.until(() => expect(timer.pending).toBe(31));
    expect(PullRequestBatches.sizes(context).length).toBe(2);
  });

  it("reads numbers of github.com branches in one request with their checks, and keeps them when a read finds nothing", async () => {
    const cloud = [feature, third].map(t => new PullRequestBranch("github.com", t.path, t.branch));
    let isFound = true;
    context.answerModule(PullRequestBatches.method, t => {
      const query = PullRequestBatchQuery.fromJson(t);
      return new HostPullRequestBatch(query.references.map(u => isFound ? HostPullRequestBatchEntry.answered(new BranchPullRequest(
        PullRequestSamples.item("app", u.number, state), [new HostCheck("build", CheckState.Failed, null)]))
        : HostPullRequestBatchEntry.failed(PullRequestReadFailure.NotFound)),
      query.branches.map(() => HostPullRequestBatchEntry.answered(new BranchPullRequest(null, [])))).toJson();
    });
    const reads = cloud.map((t, index) => watch.follow(t, index + 5));
    await Wait.until(() => expect(reads.map((t, index) => t()?.numbered(index + 5)?.isFailing)).toEqual([true, true]));
    expect(PullRequestBatches.sizes(context)).toEqual([[2, 0], [0, 2]]);

    isFound = false;
    watch.readAll();
    await Wait.until(() => expect([PullRequestBatches.sizes(context).length, timer.pending]).toEqual([4, 2]));
    expect(reads.map((t, index) => t()?.numbered(index + 5)?.isFailing)).toEqual([true, true]);
  });

  it("asks for a github.com branch's other numbers in one request, whether the branch has a pull request or none, and fails only the one unread", async () => {
    let answer = new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks);
    context.answerModule(PullRequestBatches.method, t => {
      const query = PullRequestBatchQuery.fromJson(t);
      return new HostPullRequestBatch(query.references.map(u => u.number === 6 ? HostPullRequestBatchEntry.failed(PullRequestReadFailure.Unavailable)
        : HostPullRequestBatchEntry.answered(new BranchPullRequest(PullRequestSamples.item("app", u.number, state), checks))),
      query.branches.map(() => HostPullRequestBatchEntry.answered(answer))).toJson();
    });
    const unread = "Couldn't read noldova-com/app #6: GitHub gave no usable answer.";
    const cloud = new PullRequestBranch("github.com", "noldova-com/app", "feature");
    const read = [5, 6, 7].map(t => watch.follow(cloud, t))[0];
    await Wait.until(() => expect([read?.()?.pullRequest?.item.title, read?.()?.numbered(5)?.item.title, read?.()?.unreadOf(6)])
      .toEqual(["Change 7", "Change 5", unread]));
    expect(PullRequestBatches.sizes(context)).toEqual([[1, 0], [0, 2]]);

    answer = new BranchPullRequest(null, []);
    watch.readAgain(cloud);
    await Wait.until(() => expect(read?.()?.pullRequest).toBeNull());
    expect([5, 6, 7].map(t => read?.()?.numbered(t)?.item.title)).toEqual(["Change 5", undefined, "Change 7"]);
    expect([read?.()?.unreadOf(6), PullRequestBatches.sizes(context)]).toEqual([unread, [[1, 0], [0, 2], [1, 0], [0, 3]]]);
  });

  it("says a number is still read when it is newly followed on a branch that has its answer, until it is found, missing or unread", async () => {
    const read = watch.follow(feature);
    await Wait.until(() => expect(read()?.pullRequest?.item.title).toBe("Change 7"));
    for (const number of [5, 6, 8]) {
      const answer = new DeferredResponse();
      context.answerModule("git-github.readReference", t => HostReference.fromJson(t).number === number ? answer.promise : null);
      watch.follow(feature, number);
      expect([read()?.pullRequest?.item.title, read()?.isPending(7), read()?.isPending(number)]).toEqual(["Change 7", false, true]);
      if (number === 5)
        answer.resolve(PullRequestSamples.item("app", 5, state).toJson());
      else if (number === 6)
        answer.resolve(null);
      else
        answer.reject(PullRequestSamples.failure("offline"));
      await Wait.until(() => expect(read()?.isPending(number)).toBe(false));
    }
    expect([5, 6, 8].map(t => read()?.numbered(t)?.item.title)).toEqual(["Change 5", undefined, undefined]);
    expect([5, 6, 8].map(t => read()?.unreadOf(t))).toEqual([null, null, "Couldn't read noldova-com/app #8: offline"]);
  });

  it("reads a number at once that was followed while the branch's first read was already at its numbers", async () => {
    const answer = new DeferredResponse();
    context.answerModule("git-github.readReference", () => answer.promise);
    const read = watch.follow(feature, 5);
    await Wait.until(() => expect(context.requestCount("git-github.readReference")).toBe(1));
    watch.follow(feature, 6);
    context.answerModule("git-github.readReference", t => PullRequestSamples.item("app", HostReference.fromJson(t).number, state).toJson());
    answer.resolve(PullRequestSamples.item("app", 5, state).toJson());

    await Wait.until(() => expect([5, 6].map(t => read()?.numbered(t)?.item.title)).toEqual(["Change 5", "Change 6"]));
    expect([context.requestCount(method), timer.pending]).toEqual([2, 1]);
  });

  it("gives a number it can't ask for during a rate limit the limit as its failure, and reads it once the limit ends", async () => {
    let isLimited = true;
    context.answerModule("git-github.readReference", t => {
      if (isLimited)
        throw new RuntimeRequestException("Unavailable", "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: timer.time + 60_000 });
      return PullRequestSamples.item("app", HostReference.fromJson(t).number, state).toJson();
    });
    const textOf = (number: number): string => `Couldn't read noldova-com/app #${number}: The rate limit is used up.`;
    const read = watch.follow(feature, 5);
    watch.follow(feature, 6);
    await Wait.until(() => expect([5, 6].map(t => read()?.unreadOf(t))).toEqual([textOf(5), textOf(6)]));
    watch.follow(feature, 8);
    expect([read()?.isPending(8), read()?.unreadOf(8), read()?.unreadOf(5)]).toEqual([false, textOf(8), textOf(5)]);
    expect(context.requestCount("git-github.readReference")).toBe(1);

    isLimited = false;
    timer.time += 60_000;
    timer.fire();
    await Wait.until(() => expect([5, 6, 8].map(t => read()?.numbered(t)?.item.title)).toEqual(["Change 5", "Change 6", "Change 8"]));
    expect(read()?.unread.size).toBe(0);
  });

  it("drops what it showed of a branch or a number that GitHub no longer shows to any sign-in", async () => {
    const cloud = new PullRequestBranch("github.com", "noldova-com/app", "feature");
    const denied = HostPullRequestBatchEntry.failed(PullRequestReadFailure.SignedOut);
    let hidden: readonly string[] = [];
    context.answerModule(PullRequestBatches.method, t => {
      const query = PullRequestBatchQuery.fromJson(t);
      return new HostPullRequestBatch(query.references.map(u => hidden.includes("number") ? denied
        : HostPullRequestBatchEntry.answered(new BranchPullRequest(PullRequestSamples.item("app", u.number, state), checks))),
      query.branches.map(() => hidden.includes("branch") ? denied
        : HostPullRequestBatchEntry.answered(new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks)))).toJson();
    });
    const read = watch.follow(cloud, 5);
    await Wait.until(() => expect(read()?.numbered(5)?.item.title).toBe("Change 5"));

    hidden = ["number"];
    watch.readAgain(cloud);
    await Wait.until(() => expect(read()?.unreadOf(5)).toBe("Couldn't read noldova-com/app #5: Sign in to GitHub to see it."));
    expect([read()?.pullRequest?.item.title, read()?.others]).toEqual(["Change 7", []]);
    hidden = [];
    watch.readAgain(cloud);
    await Wait.until(() => expect(read()?.numbered(5)?.item.title).toBe("Change 5"));
    hidden = ["branch"];
    watch.readAgain(cloud);
    await Wait.until(() => expect(read()?.failure).toBe("Couldn't read the pull request of noldova-com/app feature: Sign in to GitHub to see it."));
    expect([read()?.pullRequest, read()?.others, read()?.isPending(5)]).toEqual([null, [], false]);
  });

  it("drops a second account's answers, a late one too, once that account signs out while the first stays signed in", async () => {
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("ada", "bob"));
    const read = watch.follow(feature);
    await Wait.until(() => expect(read()?.pullRequest?.item.title).toBe("Change 7"));
    const late = new DeferredResponse();
    context.answerModule(method, () => late.promise);
    watch.readAgain(feature);
    context.answerModule(method, () => {
      throw PullRequestSamples.failure("Not Found");
    });
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("ada"));
    expect(read()).toBeNull();
    late.resolve(new BranchPullRequest(PullRequestSamples.item("app", 7, state), checks).toJson());

    await Wait.until(() => expect(read()?.failure).toBe("Couldn't read the pull request of noldova-com/app feature: Not Found"));
    expect(read()?.pullRequest).toBeNull();
  });

  it("reads a live pull request at once when something happens to it, once more at the usual pace, and then only rarely", async () => {
    const cloud = new PullRequestBranch("github.com", "noldova-com/app", "feature");
    const seven = new HostReferenceList([new HostReference("git-github", "noldova-com", "app", 7)]).toJson();
    context.activeDependencies.add("git-github");
    context.answerModule("git-github.followPullRequests", () => seven);
    PullRequestBatches.serve(context);
    watch.follow(cloud);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 180_000]));
    timer.fire();
    await Wait.until(() => expect(timer.waits.slice(2)).toEqual([1_800_000]));

    checks = [new HostCheck("build", CheckState.Running, null)];
    context.emitModule("git-github.pullRequestsChanged", seven);
    await Wait.until(() => expect(timer.waits.slice(3)).toEqual([60_000]));
    timer.fire();
    await Wait.until(() => expect(timer.waits.slice(4)).toEqual([300_000]));

    context.emitModule("git-github.pullRequestsChanged", new HostReferenceList([new HostReference("git-github", "noldova-com", "app", 8)]).toJson());
    context.emitModule("git-github.livePullRequestsChanged", new HostReferenceList([]).toJson());
    await Wait.until(() => expect(timer.waits.slice(5)).toEqual([60_000]));
    expect([PullRequestBatches.sizes(context).length, timer.pending]).toEqual([5, 1]);
  });

  it("tries a live pull request again as soon as any other when a read of it fails, and reads it rarely once one succeeds", async () => {
    const seven = new HostReferenceList([new HostReference("git-github", "noldova-com", "app", 7)]).toJson();
    context.activeDependencies.add("git-github");
    context.answerModule("git-github.followPullRequests", () => seven);
    PullRequestBatches.serve(context);
    watch.follow(new PullRequestBranch("github.com", "noldova-com/app", "feature"));
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 180_000]));

    failure = PullRequestSamples.failure("offline");
    timer.fire();
    await Wait.until(() => expect(timer.waits.slice(2)).toEqual([360_000]));
    failure = null;
    timer.fire();
    await Wait.until(() => expect(timer.waits.slice(3)).toEqual([1_800_000]));
  });

  it("reads each live pull request once at once when the computer wakes or is online again, and no other", async () => {
    context.activeDependencies.add("git-github");
    context.answerModule("git-github.followPullRequests",
      () => new HostReferenceList([new HostReference("git-github", "noldova-com", "app", 7)]).toJson());
    PullRequestBatches.serve(context);
    context.answerModule(method, t => new BranchPullRequest(PullRequestSamples.item("app", BranchQuery.fromJson(t).branch === "feature" ? 7 : 8, state),
      checks).toJson());
    watch.follow(new PullRequestBranch("github.com", "noldova-com/app", "feature"));
    watch.follow(new PullRequestBranch("github.com", "noldova-com/app", "next"));
    await Wait.until(() => expect(PullRequestBatches.sizes(context)).toEqual([[2, 0], [1, 0]]));
    await Wait.until(() => expect(timer.pending).toBe(2));

    timer.comeBack();
    await Wait.until(() => expect([PullRequestBatches.sizes(context), timer.pending]).toEqual([[[2, 0], [1, 0], [1, 0]], 2]));
    expect(context.requests.filter(t => t.method === method).map(t => BranchQuery.fromJson(t.parameters).branch))
      .toEqual(["feature", "next", "feature", "feature"]);
  });

  it("follows the open pull requests on github.com it shows, those with running checks first, then the newest, and none while hidden", async () => {
    const items = new Map([["a", PullRequestSamples.item("app", 1, ReferenceState.Open)], ["b", PullRequestSamples.item("app", 2, ReferenceState.Draft)],
      ["c", PullRequestSamples.item("app", 3, ReferenceState.Merged)], ["d", PullRequestSamples.item("app", 4, ReferenceState.Open)]]);
    const newest = new PullRequestBranch("github.com", "noldova-com/app", "d");
    const cloud = [...["a", "b", "c", "none"].map(t => new PullRequestBranch("github.com", "noldova-com/app", t)), newest];
    const followed = (): string | undefined => context.requests.filter(t => t.method === "git-github.followPullRequests")
      .map(t => PullRequestFollow.fromJson(t.parameters).references.map(u => u.number).join(" ")).at(-1);
    context.activeDependencies.add("git-github");
    context.answerModule("git-github.followPullRequests", () => new HostReferenceList([]).toJson());
    PullRequestBatches.serve(context);
    context.answerModule(method, t => {
      const { branch } = BranchQuery.fromJson(t);
      const item = items.get(branch) ?? (branch === "feature" ? PullRequestSamples.item("app", 7, state) : null);
      return new BranchPullRequest(item, Object.isNull(item) ? []
        : [new HostCheck("build", branch === "b" ? CheckState.Running : CheckState.Succeeded, null)]).toJson();
    });
    watch.follow(feature);
    for (const branch of cloud)
      watch.follow(branch);
    await Wait.until(() => expect(followed()).toBe("2 4 1"));

    watch.unfollow(newest);
    await Wait.until(() => expect(followed()).toBe("2 1"));
    timer.hide();
    await Wait.until(() => expect(followed()).toBe(""));
    timer.show();
    await Wait.until(() => expect(followed()).toBe("2 1"));
    watch.stop();
    await Wait.until(() => expect(followed()).toBe(""));
  });

  it("keeps one watch for each window until the window releases it", () => {
    const shared = new FakeWindowPartContext();
    PullRequestWatch.release(shared);
    const first = PullRequestWatch.of(shared);

    expect(PullRequestWatch.of(shared)).toBe(first);
    PullRequestWatch.release(shared);
    expect(PullRequestWatch.of(shared)).not.toBe(first);
    PullRequestWatch.release(shared);
  });
});
