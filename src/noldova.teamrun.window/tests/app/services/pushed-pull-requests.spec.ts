/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, DeviceCode, HostAccount, HostingNames, HostPullRequest, HostPullRequestCommitIds, HostPullRequestHead,
  HostPullRequestHeads, HostReference, HostRepositoryOrigin, HostSignIn, PullRequestHeadsQuery, ReferenceState, RepositoryQuery } from "@noldova/git.hosting.protocol";
import { CreatedPullRequest, EventName, MessageStatus, MethodName, MissingPullRequests, PullRequestEndParams, PullRequestsMatch, PullRequestsMatchParams,
  PullRequestsOpenParams, PullRequestTextParams, PushedRepository, PushedRepositoryList } from "@noldova/teamrun.protocol";

import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { PushedPullRequests } from "../../../src/app/services/pushed-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { KeptPullRequests } from "../../fixtures/kept-pull-requests.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PushedPullRequests", () => {
  const heads = "git-github.readPullRequestHeads";
  const branch = "git-github.readBranchPullRequest";
  const commits = "git-github.readPullRequestCommitIds";
  const text = "git-github.readPullRequest";
  const origin = "git-github.readRepositoryOrigin";
  const [older, newer] = ["a".repeat(40), "b".repeat(40)];
  const app = new PushedRepository("github.com", "noldova-com/app");
  const site = new PushedRepository("github.com", "noldova-com/site");
  const fork = new PushedRepository("github.com", "dev/app");
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let pushed: PushedPullRequests;
  let repositories: readonly PushedRepository[];
  let failure: Error | null;
  let answer: HostPullRequestHeads;
  let later: readonly HostPullRequestHeads[];
  let sent: PullRequestsMatchParams[];
  let undecided: readonly number[];
  let unread: readonly number[];
  let origins: Map<string, HostRepositoryOrigin>;

  const headOf = (number: number, name: string, headCommit: string | null = newer): HostPullRequestHead => new HostPullRequestHead(
    new HostReference("git-github", "noldova-com", "app", number),
    `Change ${number}`, `https://github.com/noldova-com/app/pull/${number}`, name, "main", undefined, headCommit);
  const fullList = (page: number = 1): HostPullRequestHeads => new HostPullRequestHeads(Array.from({ length: 100 },
    (_, index) => headOf((page === 1 ? 0 : page * 1000) + index + 1, `b${(page === 1 ? 0 : page * 1000) + index + 1}`)), true);
  const endless = (): void => {
    answer = fullList(1);
    later = Array.from({ length: 9 }, (_, index) => fullList(index + 2));
  };
  const textOf = (number: number): JsonValue => new HostPullRequest(PullRequestSamples.item("app", number, ReferenceState.Open), [], [], [], false,
    "Closes #7.", null, []).toJson();
  const savedTexts = (): readonly (readonly string[])[] => context.allParametersOf(MethodName.PullRequestTextSave).map(t => PullRequestTextParams.fromJson(t))
    .map(t => [t.host, t.path, t.url, t.commitId, t.text]);
  const matches = (): readonly string[] => sent.map(t => `${t.path} ${t.forkPath} ${t.pullRequests.map(p => p.head.number).join("+")}`);
  const listFork = (): void => {
    repositories = [fork];
    origins.set(fork.path, new HostRepositoryOrigin("dev/app-today", app.path));
    context.answerModule(heads, t => (PullRequestHeadsQuery.fromJson(t).path === app.path ? answer : new HostPullRequestHeads([], false)).toJson());
    answer = new HostPullRequestHeads([headOf(1, "one"), headOf(2, "dev/app-today:one"), headOf(3, "dev/app:one"), headOf(4, "eve/app:one")], false);
  };
  const leftOf = (...numbers: readonly number[]): JsonValue =>
    new MissingPullRequests(numbers.map(t => PullRequestSamples.created("c1", "app", t, `b${t}`)), null, 0).toJson();
  const limitedFor = (milliseconds: number): RuntimeRequestException =>
    new RuntimeRequestException(FailureCode.Unavailable, "slow down", { [HostingNames.rateLimitedUntilDetail]: timer.now() + milliseconds });
  const signIn = (value: HostSignIn): void => context.emitModule("git-github.signInChanged", value.toJson());

  beforeEach(() => {
    repositories = [app];
    failure = null;
    sent = [];
    undecided = [];
    unread = [];
    origins = new Map();
    answer = new HostPullRequestHeads([headOf(1, "one"), headOf(2, "two")], false);
    later = [];
    timer = new ManualPullRequestTimer();
    context = new FakeWindowPartContext()
      .answer(MethodName.PushedRepositoryList, () => new PushedRepositoryList(repositories).toJson())
      .answer(MethodName.PullRequestsMatch, (parameters: JsonValue) => {
        const match = PullRequestsMatchParams.fromJson(parameters);
        sent.push(match);
        return new PullRequestsMatch(match.pullRequests.length > 2 ? ["late", "merged", "gone"] : [],
          match.pullRequests.filter(t => !t.isWhole && undecided.includes(t.head.number)).map(t => t.head.url),
          match.pullRequests.filter(t => unread.includes(t.head.number)).map(t => t.head.url)).toJson();
      })
      .answerModule(heads, (parameters: JsonValue) => {
        if (!Object.isNull(failure))
          throw failure;
        const page = PullRequestHeadsQuery.fromJson(parameters).page;
        return (page === 1 ? answer : later[page - 2] ?? new HostPullRequestHeads([], false)).toJson();
      })
      .answerModule(origin, (parameters: JsonValue) => {
        const { path } = RepositoryQuery.fromJson(parameters);
        return (origins.get(path) ?? new HostRepositoryOrigin(path, null)).toJson();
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

  it.each([
    [ReferenceState.Merged, "2026-12-30T09:00:00.001Z"], [ReferenceState.Closed, null]
  ])("reads each pull request that left the open ones once and tells the engine how it ended: %s", async (state, mergedAt) => {
    const at = Date.parse("2026-12-30T09:00:00.000Z");
    PullRequestBatches.serve(context).answer(MethodName.PullRequestsOpen, () => new MissingPullRequests([
      PullRequestSamples.created("c1", "app", 7, "seven"), PullRequestSamples.created("c1", "app", 8, "eight")], null, 0).toJson())
      .answerModule("git-github.readReference", t => {
        const { number } = HostReference.fromJson(t);
        return number === 8 ? PullRequestSamples.item("app", 8, ReferenceState.Draft).toJson()
          : PullRequestSamples.item("app", 7, state, at).toJson();
      });

    await pushed.startAsync();

    await Wait.until(() => expect(context.allParametersOf(MethodName.PullRequestEnd).map(t => PullRequestEndParams.fromJson(t).toJson()))
      .toEqual([{ url: "https://github.com/noldova-com/app/pull/7", title: "Change 7", mergedAt, sightings: 0 }]));
    expect(context.allParametersOf(MethodName.PullRequestsOpen)).toEqual([new PullRequestsOpenParams("github.com", app.path, [1, 2], false),
      new PullRequestsOpenParams("github.com", app.path, [1, 2], true),
      new PullRequestsOpenParams("github.com", app.path, [8], false, [8])].map(t => t.toJson()));
    expect(context.requestCount(PullRequestBatches.method)).toBe(1);
  });

  it.each([
    ["open", "page fails", "merged", "listed"],
    ["open", "match fails", "merged", "listed"],
    ["open", "commits fail", "merged", "listed"],
    ["open", "found by its branch, then the match fails", "merged", "listed"],
    ["open", "listed", "merged", "lookup fails", "listed"],
    ["open", "listed", "not listed", "merged", "listed"],
    ["draft", "listed", "not listed", "merged", "listed"],
    ["open", "listed", "gone", "merged", "listed"],
    ["open", "listed", "closed", "listed", "open", "pushed, page fails", "merged", "listed"],
    ["open", "watched", "merged", "watched", "listed"],
    ["open", "watched", "closed", "listed", "open", "watched", "released", "merged", "listed"],
    ["open", "watched", "released", "closed", "listed", "open", "watched", "released", "merged", "listed"],
    ["open", "watched", "closed", "watched", "listed", "open", "pushed, listed", "watch fails", "released", "merged", "listed"]
  ].flatMap(t => [{ steps: t, hasOther: false }, { steps: t, hasOther: true }]))(
    "tells of a merge once whatever came before it: $steps, with another open one: $hasOther", async ({ steps, hasOther }) => {
    const seven = new PullRequestBranch("github.com", app.path, "seven");
    const states = new Map([["open", ReferenceState.Open], ["draft", ReferenceState.Draft], ["closed", ReferenceState.Closed], ["merged", ReferenceState.Merged]]);
    const openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];
    const others = hasOther ? [headOf(1, "one")] : [];
    const kept = KeptPullRequests.serve(PullRequestBatches.serve(context), timer, 7, 9999);
    const chats = new ManualPullRequestTimer();
    const watch = new PullRequestWatch(context, chats);
    let state: ReferenceState = ReferenceState.Open;
    let step = "";
    let isFollowed = false;
    const failAt = (...failing: readonly string[]): void => {
      if (failing.includes(step))
        throw PullRequestSamples.failure("offline");
    };
    const isByBranch = (): boolean => step.startsWith("found");
    context.answerModule(heads, t => {
      if (PullRequestHeadsQuery.fromJson(t).page > 1)
        failAt("page fails");
      const isListed = openStates.includes(state) && !["not listed", "gone"].includes(step) && !isByBranch();
      const hasMore = step === "page fails" || isByBranch();
      const rows = [...others, ...isListed ? [headOf(7, "seven")] : []];
      const more = Array.from({ length: hasMore ? 100 - rows.length : 0 }, (_, index) => headOf(1_000 + index, `b${1_000 + index}`));
      return new HostPullRequestHeads([...rows, ...more], hasMore).toJson();
    }).answer(MethodName.PullRequestsMatch, t => {
      const numbers = PullRequestsMatchParams.fromJson(t).pullRequests.map(p => p.head);
      if (numbers.some(p => p.number === 7))
        failAt("match fails", "found by its branch, then the match fails");
      return new PullRequestsMatch(isByBranch() ? ["seven"] : [], step === "commits fail" ? numbers.map(p => p.url) : []).toJson();
    }).answerModule(commits, () => {
      throw PullRequestSamples.failure("offline");
    }).answerModule(branch, () => {
      failAt("watch fails");
      return new BranchPullRequest(PullRequestSamples.item("app", 7, state), []).toJson();
    }).answerModule("git-github.readReference", () => {
      failAt("lookup fails");
      return step === "gone" ? null : PullRequestSamples.item("app", 7, state).toJson();
    });
    const listAsync = async (isPushed: boolean): Promise<void> => {
      const reads = context.requestCount(heads);
      timer.time += 1_800_000;
      if (isPushed || reads === 0)
        pushed.readAgain(app);
      else
        timer.fire();
      await Wait.until(() => expect([context.requestCount(heads) > reads, pushed.readsOf(app).isReading]).toEqual([true, false]));
    };
    const watchAsync = async (): Promise<void> => {
      const reads = context.requestCount(branch);
      chats.time += 1_800_000;
      if (isFollowed)
        chats.fire();
      else
        watch.follow(seven);
      isFollowed = true;
      await Wait.until(() => expect([context.requestCount(branch) > reads, chats.pending]).toEqual([true, 1]));
    };
    const release = (): void => {
      watch.unfollow(seven);
      isFollowed = false;
    };

    for (const next of steps) {
      const isPushed = next.startsWith("pushed, ");
      step = isPushed ? next.slice("pushed, ".length) : next;
      state = states.get(step) ?? state;
      if (step === "released")
        release();
      else if (step.startsWith("watch"))
        await watchAsync();
      else if (!states.has(step))
        await listAsync(isPushed);
    }
    await Wait.until(() => expect(kept.ends.at(-1)).toBe("7 merged"));

    expect(kept.ends.slice(0, -1)).toEqual(steps.includes("closed") ? ["7 closed"] : []);
    expect([[...kept.open], timer.pending]).toEqual([[], others.length]);
    watch.stop();
  });

  it("plans the usual read once the engine learns that a pull request is open again, also while it reads, and no second one", async () => {
    const asked = new DeferredResponse();
    answer = new HostPullRequestHeads([], false);
    context.answerModule(origin, () => asked.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(origin)).toBe(1));

    context.emit(EventName.PullRequestReopened, app.toJson());
    asked.resolve(new HostRepositoryOrigin(app.path, null).toJson());
    await Wait.until(() => expect(timer.waits).toEqual([1_800_000]));
    context.emit(EventName.PullRequestReopened, app.toJson());
    context.emit(EventName.PullRequestReopened, site.toJson());

    expect([timer.waits, timer.pending, context.requestCount(heads)]).toEqual([[1_800_000, 1_800_000], 2, 1]);
    timer.time += 1_800_000;
    timer.fire();
    await Wait.until(() => expect([context.requestCount(heads), pushed.readsOf(app).isReading, pushed.readsOf(site).isReading]).toEqual([3, false, false]));
    expect(timer.pending).toBe(0);
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c1", "app", 7, "seven").toJson());
    expect([timer.waits.length, timer.pending]).toEqual([3, 1]);
  });

  it("follows a chat's pull request seen open in a repository no list had, also when an older list comes after, until its merge", async () => {
    repositories = [site];
    let state: ReferenceState = ReferenceState.Open;
    const kept = KeptPullRequests.serve(PullRequestBatches.serve(context), timer, 7);
    const seven = new PullRequestBranch("github.com", app.path, "seven");
    const watch = new PullRequestWatch(context, new ManualPullRequestTimer());
    const older = new DeferredResponse();
    context.answerModule(heads, () => new HostPullRequestHeads([], false).toJson())
      .answerModule(branch, () => new BranchPullRequest(PullRequestSamples.item("app", 7, state), []).toJson())
      .answerModule("git-github.readReference", () => PullRequestSamples.item("app", 7, state).toJson());
    await pushed.startAsync();
    await Wait.until(() => expect([context.requestCount(heads), pushed.readsOf(site).isReading]).toEqual([1, false]));

    context.answer(MethodName.PushedRepositoryList, () => older.promise);
    context.emit(EventName.StateInvalidated, null);
    watch.follow(seven);
    await Wait.until(() => expect([...kept.open]).toEqual([7]));
    older.resolve(new PushedRepositoryList([site]).toJson());
    await older.promise;
    watch.unfollow(seven);
    state = ReferenceState.Merged;
    timer.time += 1_800_000;
    timer.fire();

    await Wait.until(() => expect(kept.ends).toEqual(["7 merged"]));
    await Wait.until(() => expect(pushed.readsOf(app).isReading).toBe(false));
    expect([kept.open.size, timer.pending]).toEqual([0, 0]);
    watch.stop();
  });

  it("takes no older close of a pull request a chat saw open meanwhile, and reads on until its merge", async () => {
    const closing = new DeferredResponse();
    const kept = KeptPullRequests.serve(PullRequestBatches.serve(context), timer, 7);
    const seven = new PullRequestBranch("github.com", app.path, "seven");
    const watch = new PullRequestWatch(context, new ManualPullRequestTimer());
    answer = new HostPullRequestHeads([headOf(7, "seven")], false);
    context.answerModule(branch, () => new BranchPullRequest(PullRequestSamples.item("app", 7, ReferenceState.Open), []).toJson())
      .answerModule("git-github.readReference", () => closing.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(timer.pending).toBe(1));
    answer = new HostPullRequestHeads([], false);
    timer.fire();
    await Wait.until(() => expect(context.requestCount("git-github.readReference")).toBe(1));

    const told = context.count(MethodName.PullRequestsOpen);
    watch.follow(seven);
    await Wait.until(() => expect(context.count(MethodName.PullRequestsOpen)).toBe(told + 1));
    watch.unfollow(seven);
    closing.resolve(PullRequestSamples.item("app", 7, ReferenceState.Closed).toJson());
    await Wait.until(() => expect(pushed.readsOf(app).isReading).toBe(false));
    expect([[...kept.open], kept.ends, timer.pending, timer.waits.at(-1)]).toEqual([[7], [], 1, 1_800_000]);

    context.answerModule("git-github.readReference", () => PullRequestSamples.item("app", 7, ReferenceState.Merged).toJson());
    timer.time += 1_800_000;
    timer.fire();
    await Wait.until(() => expect([kept.ends, pushed.readsOf(app).isReading]).toEqual([["7 merged"], false]));
    expect(timer.pending).toBe(0);
    watch.stop();
  });

  it("looks up a newly missing pull request at once, and one that is still open again only when its half hour is over", async () => {
    const asked: number[] = [];
    KeptPullRequests.serve(PullRequestBatches.serve(context), timer, 7, 8);
    context.answerModule("git-github.readReference", t => {
      const { number } = HostReference.fromJson(t);
      asked.push(number);
      return PullRequestSamples.item("app", number, ReferenceState.Open).toJson();
    });
    const readAsync = async (rows: readonly HostPullRequestHead[], isDue: boolean): Promise<readonly number[]> => {
      const waits = timer.waits.length;
      answer = new HostPullRequestHeads(rows, false);
      asked.length = 0;
      if (isDue)
        timer.fire();
      else
        pushed.readAgain(app);
      await Wait.until(() => expect(timer.waits.length).toBe(waits + 1));
      return [...asked, timer.waits.at(-1) ?? 0];
    };

    const first = await readAsync([headOf(7, "seven"), headOf(8, "eight")], false);
    const missing = await readAsync([headOf(8, "eight")], false);
    timer.time += 600_000;
    const early = await readAsync([], false);
    timer.time += 1_200_000;
    const due = await readAsync([], true);

    expect([first, missing, early, due]).toEqual([[1_800_000], [7, 1_800_000], [8, 1_200_000], [7, 600_000]]);
  });

  it("goes on with the repository when the ends can't be read, and waits as GitHub says", async () => {
    unread = [1];
    context.answer(MethodName.PullRequestsOpen, () => leftOf(7)).answerModule(PullRequestBatches.method, () => {
      throw limitedFor(600_000);
    });

    await pushed.startAsync();

    await Wait.until(() => expect(context.lines).toContain("Couldn't read which pull requests of noldova-com/app were merged: slow down"));
    await Wait.until(() => expect(timer.waits).toEqual([600_000]));
    expect([[...pushed.readsOf(app).open ?? []], pushed.readsOf(app).failure, context.requestCount(text)]).toEqual([[1, 2], null, 0]);
  });

  it.each([
    [MethodName.PullRequestsOpen, null], [null, "git-github.readReference"], [MethodName.PullRequestEnd, null]
  ])("goes on until it knows how a pull request ended when a step fails in a repository without open ones, and then stops: %s %s", async (step, read) => {
    answer = new HostPullRequestHeads([], false);
    let isEnded = false;
    let failures = 2;
    const failing = (handler: (parameters: JsonValue) => JsonValue) => (parameters: JsonValue): JsonValue => {
      if (failures-- > 0)
        throw PullRequestSamples.failure("offline");
      return handler(parameters);
    };
    const open = (): JsonValue => isEnded ? leftOf() : leftOf(7);
    const merged = (): JsonValue => PullRequestSamples.item("app", 7, ReferenceState.Merged).toJson();
    const end = (): JsonValue => {
      isEnded = true;
      return null;
    };
    PullRequestBatches.serve(context).answer(MethodName.PullRequestsOpen, step === MethodName.PullRequestsOpen ? failing(open) : open)
      .answerModule("git-github.readReference", Object.isNull(read) ? merged : failing(merged))
      .answer(MethodName.PullRequestEnd, step === MethodName.PullRequestEnd ? failing(end) : end);

    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([120_000]));
    timer.time += 120_000;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([120_000, 240_000]));
    expect(isEnded).toBe(false);
    timer.time += 240_000;
    timer.fire();
    await Wait.until(() => expect(pushed.readsOf(app).isReading).toBe(false));

    expect([isEnded, timer.pending, timer.waits.length, context.requestCount(heads)]).toEqual([true, 0, 2, 3]);
    expect(context.count(MethodName.PullRequestEnd)).toBe(step === MethodName.PullRequestEnd ? 3 : 1);
  });

  it("asks no more how a pull request ended once GitHub shows it the repository no longer", async () => {
    answer = new HostPullRequestHeads([], false);
    context.fail(MethodName.PullRequestsOpen, "offline");
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([120_000]));

    answer = HostPullRequestHeads.unseen();
    timer.fire();
    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("noldova-com/app"));

    expect([timer.pending, pushed.readsOf(app).open]).toEqual([0, null]);
  });

  it("starts no read of an end once GitHub told it to wait while the engine answered, and reads it when that is over", async () => {
    repositories = [app, site];
    const asked = new DeferredResponse();
    PullRequestBatches.serve(context).answerModule("git-github.readReference", () => PullRequestSamples.item("app", 7, ReferenceState.Merged).toJson())
      .answer(MethodName.PullRequestsOpen, () => asked.promise)
      .answerModule(heads, t => {
        if (PullRequestHeadsQuery.fromJson(t).path === site.path)
          throw limitedFor(600_000);
        return new HostPullRequestHeads([], false).toJson();
      });
    await pushed.startAsync();
    await Wait.until(() => expect([timer.waits, context.count(MethodName.PullRequestsOpen)]).toEqual([[600_000], 1]));
    asked.resolve(leftOf(7));
    await Wait.until(() => expect(timer.waits).toEqual([600_000, 600_000]));
    expect(context.requestCount(PullRequestBatches.method)).toBe(0);

    timer.time += 600_000;
    context.answer(MethodName.PullRequestsOpen, () => leftOf(7)).answerModule(heads, () => new HostPullRequestHeads([], false).toJson());
    timer.fire();

    await Wait.until(() => expect(context.count(MethodName.PullRequestEnd)).toBeGreaterThan(0));
  });

  it("waits as long as the longest of GitHub's answers says when several ends can't be read, and keeps those it could", async () => {
    const answers = new Map<number, () => JsonValue>([
      [7, () => {
        throw PullRequestSamples.failure("offline");
      }],
      [8, () => {
        throw limitedFor(300_000);
      }],
      [9, () => {
        throw limitedFor(900_000);
      }]
    ]);
    PullRequestBatches.serve(context).answer(MethodName.PullRequestsOpen, () => leftOf(7, 8, 9, 10)).answerModule("git-github.readReference", t => {
      const { number } = HostReference.fromJson(t);
      return answers.get(number)?.() ?? PullRequestSamples.item("app", number, ReferenceState.Merged).toJson();
    });

    await pushed.startAsync();

    await Wait.until(() => expect(timer.waits).toEqual([900_000]));
    expect(context.allParametersOf(MethodName.PullRequestEnd).map(t => PullRequestEndParams.fromJson(t).url)).toEqual([
      "https://github.com/noldova-com/app/pull/10"]);
  });

  it("reads the ends fifty in a request on github.com, and on another host one by one until it tells to wait", async () => {
    const numbers = Array.from({ length: 51 }, (_, index) => index + 7);
    const merged = (parameters: JsonValue): JsonValue =>
      PullRequestSamples.item("app", HostReference.fromJson(parameters).number, ReferenceState.Merged).toJson();
    PullRequestBatches.serve(context).answer(MethodName.PullRequestsOpen, () => leftOf(...numbers)).answerModule("git-github.readReference", merged);
    await pushed.startAsync();
    await Wait.until(() => expect(context.count(MethodName.PullRequestEnd)).toBe(51));
    expect(PullRequestBatches.sizes(context)).toEqual([[0, 50], [0, 1]]);
    await Wait.until(() => expect(timer.waits).toHaveLength(1));
    pushed.stop();

    const asks = context.requestCount("git-github.readReference");
    context.answer(MethodName.PullRequestsOpen, () => new MissingPullRequests(numbers.map(t =>
      new CreatedPullRequest("c1", "github.example.com", app.path, t, `b${t}`, `https://github.example.com/${app.path}/pull/${t}`, "2026-12-11T08:00:00.000Z")), null, 0)
      .toJson()).answerModule("git-github.readReference", t => {
        if (HostReference.fromJson(t).number === 9)
          throw limitedFor(600_000);
        return merged(t);
      });
    pushed = new PushedPullRequests(context, timer);
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(600_000));

    expect([context.requestCount("git-github.readReference") - asks, context.count(MethodName.PullRequestEnd), context.requestCount(PullRequestBatches.method)])
      .toEqual([3, 53, 2]);
  });

  it("tells the engine which ones it saw open while it can't list them all, and that these aren't all", async () => {
    endless();

    await pushed.startAsync();

    await Wait.until(() => expect(timer.waits).toHaveLength(1));
    expect(context.allParametersOf(MethodName.PullRequestsOpen).map(t => PullRequestsOpenParams.fromJson(t)).map(t => [t.numbers.length, t.isWhole]))
      .toEqual([...Array.from({ length: 10 }, () => [100, false]), [1, false], [pushed.readsOf(app).open?.size, false]]);
  });

  it("reads nothing more for an account that signed out while the engine answered", async () => {
    unread = [1];
    const asked = new DeferredResponse();
    context.answer(MethodName.PullRequestsOpen, t => PullRequestsOpenParams.fromJson(t).isWhole ? asked.promise : leftOf())
      .answerModule(text, () => textOf(1));
    await pushed.startAsync();
    await Wait.until(() => expect(context.count(MethodName.PullRequestsOpen)).toBe(2));
    answer = HostPullRequestHeads.signedOut();
    signIn(HostSignIn.signedOut());
    asked.resolve(leftOf());

    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("noldova-com/app"));
    expect([context.requestCount(text), context.requestCount(origin)]).toEqual([0, 0]);
  });

  it("asks each pushed repository's host once at the start and sends what it lists to the engine", async () => {
    repositories = [app, site];

    await pushed.startAsync();

    await Wait.until(() => expect(sent.map(t => `${t.path} ${t.pullRequests.map(p => `${p.head.number}:${p.head.branch}`).join("+")}`))
      .toEqual(["noldova-com/app 1:one+2:two", "noldova-com/site 1:one+2:two"]));
    expect(context.requests.filter(t => t.method === heads).map(t => PullRequestHeadsQuery.fromJson(t.parameters).path))
      .toEqual(["noldova-com/app", "noldova-com/site"]);
    expect(context.requestCount(branch)).toBe(0);
  });

  it("sends a fork's pull requests in the repository it was made from with the fork's pushes, told by the fork's name today", async () => {
    listFork();

    await pushed.startAsync();

    await Wait.until(() => expect(matches()).toEqual(["dev/app null ", "noldova-com/app null 1+2+3+4", "noldova-com/app dev/app 2"]));
    expect([...pushed.readsOf(app).open ?? []]).toEqual([1, 2, 3, 4]);
  });

  it("reads the original too after a push to its fork, asks each only once where it comes from, and keeps it as long as the fork is named", async () => {
    listFork();
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(origin)).toBe(2));

    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(context.requestCount("teamrun.pushedRepositoryList")).toBe(2));
    context.emit(EventName.BranchPushed, fork.toJson());
    await Wait.until(() => expect(sent.length).toBe(6));
    const known = pushed.readsOf(app);
    repositories = [];
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(known.forks.size).toBe(0));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(known.isForgotten).toBe(true));

    expect([context.requestCount(origin), context.requestCount(heads)]).toEqual([2, 4]);
  });

  it("asks again where a repository comes from when GitHub didn't tell, and says when that can't be read", async () => {
    listFork();
    origins.set(fork.path, HostRepositoryOrigin.unknown());
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(origin)).toBe(1));
    context.answerModule(origin, () => {
      throw PullRequestSamples.failure("offline");
    });
    pushed.readAgain(fork);
    await Wait.until(() => expect(pushed.readsOf(fork).failure).toContain("offline"));
    context.answerModule(origin, () => new HostRepositoryOrigin(fork.path, null).toJson());
    pushed.readAgain(fork);
    await Wait.until(() => expect(pushed.readsOf(fork).failure).toBeNull());

    expect([context.requestCount(origin), pushed.readsOf(fork).original]).toEqual([3, null]);
  });

  it("asks for a fork's branches by the fork's name past ten pages, each repository going on after its own last branch", async () => {
    listFork();
    context.answerModule(heads, t => (PullRequestHeadsQuery.fromJson(t).path === app.path ? fullList(PullRequestHeadsQuery.fromJson(t).page)
      : new HostPullRequestHeads([], false)).toJson());
    const asked: string[] = [];
    context.answerModule(branch, (parameters: JsonValue) => {
      const query = BranchQuery.fromJson(parameters);
      asked.push(`${query.path} ${query.branch}`);
      return new BranchPullRequest(PullRequestSamples.item("app", 300, ReferenceState.Open), []).toJson();
    });
    context.answer(MethodName.PullRequestsMatch, (parameters: JsonValue) => {
      const match = PullRequestsMatchParams.fromJson(parameters);
      sent.push(match);
      const left = Object.isNull(match.forkPath) ? "own" : "late";
      return new PullRequestsMatch(match.path !== app.path || match.pullRequests.length === 1 ? [] : [left], []).toJson();
    });

    await pushed.startAsync();
    await Wait.until(() => expect(asked).toEqual(["noldova-com/app own", "noldova-com/app dev/app-today:late"]));
    await Wait.until(() => expect(sent.length).toBe(5));
    pushed.readAgain(app);
    await Wait.until(() => expect(sent.length).toBe(9));

    expect(sent.slice(1).map(t => `${t.forkPath} ${t.afterBranch} ${t.pullRequests.map(p => p.head.branch).slice(0, 1).join("")}`)).toEqual([
      "null null b1", "null null own", "dev/app null ", "dev/app null dev/app-today:late",
      "null own b1", "null own own", "dev/app late ", "dev/app late dev/app-today:late"]);
  });

  it("sends nothing for the next fork once it is let go while it sends another's pushes", async () => {
    listFork();
    const second = new PushedRepository("github.com", "eve/app");
    repositories = [fork, second];
    origins.set(second.path, new HostRepositoryOrigin(second.path, app.path));
    await pushed.startAsync();
    const known = pushed.readsOf(app);
    await Wait.until(() => expect([known.forks.size, known.isReading, known.isOwed]).toEqual([2, false, false]));
    sent = [];
    const held = new DeferredResponse();
    context.answer(MethodName.PullRequestsMatch, (parameters: JsonValue) => {
      const match = PullRequestsMatchParams.fromJson(parameters);
      sent.push(match);
      return Object.isNull(match.forkPath) ? new PullRequestsMatch([], []).toJson() : held.promise;
    });

    pushed.readAgain(app);
    await Wait.until(() => expect(sent.length).toBe(2));
    pushed.stop();
    held.resolve(new PullRequestsMatch([], []).toJson());
    await Wait.until(() => expect(known.isReading).toBe(false));

    expect(sent.map(t => Object.isNull(t.forkPath))).toEqual([true, false]);
  });

  it("drops a fork's origin that comes after the fork was forgotten", async () => {
    listFork();
    const late = new DeferredResponse();
    context.answerModule(origin, () => late.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(origin)).toBe(1));
    const known = pushed.readsOf(fork);
    repositories = [];
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(known.isForgotten).toBe(true));
    late.resolve(new HostRepositoryOrigin(fork.path, app.path).toJson());
    await Wait.until(() => expect(known.isReading).toBe(false));

    expect([known.original, context.requestCount(heads)]).toEqual([null, 1]);
  });

  it("reads every page of a repository's open pull requests and asks no branch when the last page ends the list", async () => {
    answer = fullList(1);
    later = [new HostPullRequestHeads(Array.from({ length: 50 }, (_, index) => headOf(2001 + index, `c${index}`)), false)];

    await pushed.startAsync();

    await Wait.until(() => expect(sent.length).toBe(1));
    expect([sent[0]?.pullRequests.length, pushed.readsOf(app).open?.size, context.requestCount(branch)]).toEqual([150, 150, 0]);
    expect(context.requests.filter(t => t.method === heads).map(t => PullRequestHeadsQuery.fromJson(t.parameters).page)).toEqual([1, 2]);
  });

  it("asks by branch for the pushes left past ten pages, sends only the open ones, then waits half an hour after a reply but not after a push", async () => {
    endless();

    await pushed.startAsync();

    await Wait.until(() => expect(sent.length).toBe(2));
    expect(sent[1]?.pullRequests.map(t => `${t.head.number}:${t.head.branch}`)).toEqual(["300:late"]);
    expect(context.requestCount(branch)).toBe(3);
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.waits).toEqual([1_800_000]);
    });
    context.emit(EventName.BranchPushed, app.toJson());
    expect(timer.pending).toBe(0);
    await Wait.until(() => expect(sent.length).toBe(4));
    await Wait.until(() => expect([context.requestCount(heads), timer.waits]).toEqual([20, [1_800_000, 1_800_000]]));
  });

  it("asks for all the commits of those the last one doesn't decide, once for each last commit, and sends them again on each read", async () => {
    undecided = [2];
    context.answerModule(commits, () => new HostPullRequestCommitIds([older, newer]).toJson());
    const wholeOf = (index: number): readonly string[] => (sent[index]?.pullRequests ?? [])
      .map(t => `${t.head.number} ${t.isWhole} ${t.commitIds.map(c => c[0]).join("")}`);

    await pushed.startAsync();
    await Wait.until(() => expect(sent.length).toBe(2));
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(sent.length).toBe(4));
    const before = context.requestCount(commits);
    answer = new HostPullRequestHeads([headOf(2, "two", older)], false);
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(sent.length).toBe(6));

    expect([wholeOf(0), wholeOf(1), wholeOf(3), before, context.requestCount(commits)])
      .toEqual([["1 false b", "2 false b"], ["2 true ab"], ["2 true ab"], 1, 2]);
    expect(context.requests.filter(t => t.method === commits).map(t => HostReference.fromJson(t.parameters).number)).toEqual([2, 2]);
  });

  it("reads the texts the engine asks for, at most 20 on each read, the others a minute later, and says how many are left", async () => {
    unread = [1];
    context.answerModule(text, t => textOf(HostReference.fromJson(t).number)).answer(MethodName.PullRequestTextSave, () => null);

    await pushed.startAsync();
    await Wait.until(() => expect(savedTexts()).toEqual([["github.com", "noldova-com/app",
      "https://github.com/noldova-com/app/pull/1", newer, "Change 1\nCloses #7."]]));

    answer = fullList();
    unread = Array.from({ length: 42 }, (_, index) => index + 2);
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Still reading which issues 22 pull requests of noldova-com/app name."));
    expect([savedTexts().length, timer.waits.at(-1)]).toEqual([21, 60_000]);
    unread = unread.slice(20);
    timer.fire();
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Still reading which issues 2 pull requests of noldova-com/app name."));
    unread = unread.slice(20);
    timer.fire();
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBeNull());
    expect(new Set(savedTexts().map(([, , url]) => url)).size).toBe(43);
  });

  it("says how many texts are left also when they were all read before", async () => {
    const saved = new Set<string>();
    let wanted = 21;
    answer = fullList();
    context.answerModule(text, t => textOf(HostReference.fromJson(t).number)).answer(MethodName.PullRequestTextSave, t => {
      saved.add(PullRequestTextParams.fromJson(t).url);
      return null;
    }).answer(MethodName.PullRequestsMatch, t => new PullRequestsMatch([], [], PullRequestsMatchParams.fromJson(t).pullRequests
      .filter(p => p.head.number <= wanted && !saved.has(p.head.url)).map(p => p.head.url)).toJson());
    const roundAsync = async (): Promise<void> => {
      await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Still reading which issues 1 pull request of noldova-com/app names."));
      await Wait.until(() => expect(timer.pending).toBe(1));
      timer.fire();
      await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBeNull());
      expect(saved.size).toBe(21);
    };
    await pushed.startAsync();
    await roundAsync();

    saved.clear();
    await Wait.until(() => expect(timer.pending).toBe(1));
    timer.fire();
    await roundAsync();

    saved.clear();
    wanted = 40;
    context.answerModule(text, t => {
      const { number } = HostReference.fromJson(t);
      if (number === 1)
        throw PullRequestSamples.failure("offline");
      return textOf(number);
    });
    await Wait.until(() => expect(timer.pending).toBe(1));
    timer.fire();
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Couldn't read which issues the pull requests of noldova-com/app name: offline"));
    await Wait.until(() => expect(timer.pending).toBe(1));
    timer.fire();
    await Wait.until(() => expect(saved.size).toBe(39));
    await Wait.until(() => expect(timer.pending).toBe(1));
    expect(pushed.readsOf(app).textFailure).toBe("Couldn't read which issues the pull requests of noldova-com/app name: offline");
  });

  it("reads a text again half an hour after it was read, also when the repository was read in between", async () => {
    const minute = 60_000;
    const readAgainAsync = async (minutes: number, count: number, wait: number): Promise<void> => {
      timer.time += minutes * minute;
      pushed.readAgain(app);
      await Wait.until(() => expect([context.requestCount(heads), timer.pending]).toEqual([count, 1]));
      expect(timer.waits.at(-1)).toBe(wait * minute);
    };
    context.answerModule(text, t => textOf(HostReference.fromJson(t).number)).answer(MethodName.PullRequestTextSave, () => null);
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([30 * minute]));

    unread = [1];
    await readAgainAsync(10, 2, 20);
    unread = [];
    await readAgainAsync(19, 3, 1);
    await readAgainAsync(1, 4, 10);
    unread = [1];
    await readAgainAsync(10, 5, 30);
    unread = [];
    await readAgainAsync(29.5, 6, 1);

    expect(savedTexts()).toHaveLength(2);
  });

  it("reads a text again after half an hour also while another one keeps failing, and that one no sooner than its own wait ends", async () => {
    const read: number[] = [];
    const waitAsync = async (minutes: number, wait: number): Promise<void> => {
      const count = timer.waits.length;
      timer.time += minutes * 60_000;
      timer.fire();
      await Wait.until(() => expect(timer.waits.length).toBe(count + 1));
      expect(timer.waits.at(-1)).toBe(wait * 60_000);
    };
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, t => {
      const { number } = HostReference.fromJson(t);
      read.push(number);
      if (number === 2)
        throw PullRequestSamples.failure("offline");
      return textOf(number);
    });
    unread = [1];
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([1_800_000]));

    unread = [2];
    await waitAsync(15, 2);
    await waitAsync(2, 4);
    await waitAsync(4, 8);
    await waitAsync(8, 1);
    unread = [1, 2];
    await waitAsync(1, 15);
    expect([read, pushed.readsOf(app).textFailure])
      .toEqual([[1, 2, 2, 2, 2, 1], "Couldn't read which issues the pull requests of noldova-com/app name: offline"]);
    unread = [2];
    await waitAsync(15, 15);
    expect(read.slice(6)).toEqual([2]);

    answer = new HostPullRequestHeads([headOf(2, "two", older)], false);
    await waitAsync(1, 2);
    expect(read.slice(7)).toEqual([2]);
  });

  it("tries a repository it couldn't read again when a text is due, and then waits as long as after any failure", async () => {
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([1_800_000]));
    failure = PullRequestSamples.failure("offline");
    for (const [minutes, wait] of [[20, 2], [2, 4], [4, 4], [4, 16]].map(t => t.map(m => m * 60_000))) {
      const count = timer.waits.length;
      timer.time += Number(minutes);
      timer.fire();
      await Wait.until(() => expect(timer.waits.length).toBe(count + 1));
      expect(timer.waits.at(-1)).toBe(wait);
    }
  });

  it("stops reading texts of a repository once it is signed out of or can't be seen", async () => {
    unread = [1];
    context.answerModule(text, () => Promise.reject(PullRequestSamples.failure("offline")));
    await pushed.startAsync();
    for (const [count, gone] of [HostPullRequestHeads.signedOut(), HostPullRequestHeads.unseen()].entries()) {
      await Wait.until(() => expect([pushed.readsOf(app).textFailure, timer.pending])
        .toEqual(["Couldn't read which issues the pull requests of noldova-com/app name: offline", 1]));
      const listed = answer;
      answer = gone;
      timer.fire();
      await Wait.until(() => expect(pushed.readsOf(app).open).toBeNull());
      await Wait.until(() => expect(pushed.readsOf(app).isReading).toBe(false));
      expect([pushed.readsOf(app).textFailure, timer.pending, context.requestCount(heads)]).toEqual([null, 0, 2 + count * 2]);
      answer = listed;
      pushed.readAgain(app);
    }
  });

  it("says which texts it couldn't read or save, waits longer after each failure, and reads the ones not tried yet first", async () => {
    const read: number[] = [];
    answer = fullList();
    unread = Array.from({ length: 21 }, (_, index) => index + 1);
    context.fail(MethodName.PullRequestTextSave, "busy").answerModule(text, t => {
      const { number } = HostReference.fromJson(t);
      read.push(number);
      return textOf(number);
    });
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Couldn't read which issues the pull requests of noldova-com/app name: busy"));
    await Wait.until(() => expect(timer.waits).toEqual([60_000]));
    expect([read.length, pushed.readsOf(app).failure]).toEqual([20, null]);

    timer.time += 60_000;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([60_000, 60_000]));
    expect(read.slice(20)).toEqual([21]);
    pushed.readAgain(app);
    await Wait.until(() => expect(timer.waits).toHaveLength(3));
    expect([read.length, timer.waits.at(-1)]).toEqual([41, 60_000]);
    unread = [];
    timer.fire();
    await Wait.until(() => expect([pushed.readsOf(app).textFailure, timer.waits.at(-1)]).toEqual([null, 1_740_000]));
  });

  it("tries a text that failed again before those read since then, also when more are due than it reads at once", async () => {
    const read: number[] = [];
    let isBusy = true;
    answer = fullList();
    unread = Array.from({ length: 21 }, (_, index) => index + 1);
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, t => {
      const { number } = HostReference.fromJson(t);
      read.push(number);
      if (number === 1 && isBusy)
        throw new RuntimeRequestException(FailureCode.Unavailable, "busy");
      return textOf(number);
    });
    await pushed.startAsync();
    await Wait.until(() => expect([read.length, timer.waits.length]).toEqual([20, 1]));

    isBusy = false;
    timer.time += 1_800_000;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toHaveLength(2));
    expect(read.slice(20)).toEqual([21, 1, ...Array.from({ length: 18 }, (_, index) => index + 2)]);
    expect(pushed.readsOf(app).textFailure).toBe("Still reading which issues 1 pull request of noldova-com/app names.");
  });

  it("reads no further text once the host's limit is used up, and goes on when it ends", async () => {
    unread = [1, 2];
    const until = timer.time + 600_000;
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, () => {
      throw new RuntimeRequestException(FailureCode.Unavailable, "The rate limit is used up.", { [HostingNames.rateLimitedUntilDetail]: until });
    });
    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(600_000));
    expect([context.requestCount(text), context.requestCount(origin), pushed.readsOf(app).textFailure])
      .toEqual([1, 0, "Couldn't read which issues the pull requests of noldova-com/app name: The rate limit is used up."]);

    context.answerModule(text, t => textOf(HostReference.fromJson(t).number));
    timer.time = until;
    timer.fire();
    await Wait.until(() => expect([savedTexts().length, context.requestCount(origin)]).toEqual([2, 1]));
  });

  it("asks where a repository comes from only once the window shows, also when no text is left", async () => {
    unread = [1];
    const read = new DeferredResponse();
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, () => read.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(text)).toBe(1));
    timer.hide();
    read.resolve(textOf(1));
    await Wait.until(() => expect(timer.waits).toEqual([60_000]));
    unread = [];
    timer.fire();
    expect([context.requestCount(origin), timer.pending]).toEqual([0, 0]);

    timer.show();
    await Wait.until(() => expect([context.requestCount(origin), timer.waits.at(-1)]).toEqual([1, 1_800_000]));
  });

  it("reads no further text while the window is hidden, and saves none for an account that signed out meanwhile", async () => {
    unread = [1, 2];
    const [first, second] = [new DeferredResponse(), new DeferredResponse()];
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, () => first.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(context.requestCount(text)).toBe(1));
    timer.hide();
    first.resolve(textOf(1));
    await Wait.until(() => expect(pushed.readsOf(app).textFailure).toBe("Still reading which issues 1 pull request of noldova-com/app names."));
    timer.fire();
    expect([context.requestCount(text), context.requestCount(origin)]).toEqual([1, 0]);

    context.answerModule(text, () => second.promise);
    timer.show();
    await Wait.until(() => expect(context.requestCount(text)).toBe(2));
    unread = [];
    signIn(HostSignIn.signedOut());
    second.resolve(textOf(2));
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(1_800_000));
    expect(savedTexts()).toHaveLength(1);
  });

  it("logs a text it couldn't read, goes on with the others, and lets a fault of its own through", async () => {
    unread = [1, 2];
    context.answer(MethodName.PullRequestTextSave, () => null).answerModule(text, t => {
      const { number } = HostReference.fromJson(t);
      if (number === 1)
        throw PullRequestSamples.failure("offline");
      return textOf(number);
    });
    await pushed.startAsync();
    await Wait.until(() => expect(savedTexts()).toHaveLength(1));
    expect(context.lines).toContain("Couldn't read which issues the pull request https://github.com/noldova-com/app/pull/1 names: offline");

    const rejections = UnhandledRejections.catch();
    context.answerModule(text, PullRequestSamples.fault);
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    rejections.stop();
  });

  it("sends no commits that aren't known, asks again for those read before the last push, and again after a sign-in", async () => {
    undecided = [1];
    answer = new HostPullRequestHeads([headOf(1, "one"), headOf(2, "unknown", null)], false);
    let ids = new HostPullRequestCommitIds([older]);
    context.answerModule(commits, () => ids.toJson());
    const readAsync = async (count: number, asks: number): Promise<void> => {
      await Wait.until(() => expect([sent.length, context.requestCount(commits)]).toEqual([count, asks]));
      context.emit(EventName.BranchPushed, app.toJson());
    };

    await pushed.startAsync();
    await readAsync(1, 1);
    ids = HostPullRequestCommitIds.unknown();
    await readAsync(2, 2);
    await readAsync(3, 2);
    await Wait.until(() => expect(sent.length).toBe(4));
    const before = context.requestCount(commits);
    ids = new HostPullRequestCommitIds([newer]);
    signIn(HostSignIn.signedOut());
    await Wait.until(() => expect(sent.length).toBe(6));

    expect([before, context.requestCount(commits), sent.map(t => t.pullRequests.some(p => p.isWhole))])
      .toEqual([2, 3, [false, false, false, false, false, true]]);
    expect(sent.every(t => t.pullRequests.length === 1)).toBe(true);
  });

  it("asks for the commits of at most twenty a read, and goes on with the others at the next", async () => {
    answer = new HostPullRequestHeads(Array.from({ length: 23 }, (_, index) => headOf(index + 1, `b${index + 1}`)), false);
    undecided = answer.rows.map(t => t.reference.number);
    context.answerModule(commits, () => new HostPullRequestCommitIds([newer]).toJson());

    await pushed.startAsync();
    await Wait.until(() => expect(sent.length).toBe(2));
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(sent.length).toBe(4));

    expect([sent[1]?.pullRequests.length, sent[3]?.pullRequests.length, context.requestCount(commits)]).toEqual([20, 23, 23]);
  });

  it("asks for at most twenty also with those found by branch, and goes on at the next read with the branch it had no read left for", async () => {
    endless();
    undecided = [...answer.rows.slice(0, 20).map(t => t.reference.number), 300];
    context.answerModule(commits, () => new HostPullRequestCommitIds([newer]).toJson());

    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).open?.has(300)).toBe(true));
    const before = [context.requestCount(commits), context.requestCount(branch)];
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(context.requestCount(branch)).toBe(4));

    expect([before, context.requestCount(commits), sent[3]?.afterBranch]).toEqual([[20, 1], 21, null]);
  });

  it("goes on after the branch last asked about, also after a failure between two", async () => {
    endless();
    const asked: string[] = [];
    context.answerModule(branch, (parameters: JsonValue) => {
      asked.push(BranchQuery.fromJson(parameters).branch);
      if (asked.length === 2)
        throw PullRequestSamples.failure("offline");
      return new BranchPullRequest(null, []).toJson();
    });

    await pushed.startAsync();
    await Wait.until(() => expect(timer.waits).toEqual([120_000]));
    timer.fire();
    await Wait.until(() => expect(asked).toEqual(["late", "merged", "late", "merged", "gone"]));

    expect(sent.map(t => t.afterBranch)).toEqual([null, "late"]);
  });

  it("forgets a repository nobody's pushes name any more, with its wait and its branches still to ask, but not one pushed to meanwhile", async () => {
    repositories = [app, site];
    failure = PullRequestSamples.failure("offline");
    await pushed.startAsync();
    await Wait.until(() => expect(timer.pending).toBe(2));
    repositories = [];
    const listed = new DeferredResponse();
    context.answer(MethodName.PushedRepositoryList, () => listed.promise);
    context.emit(EventName.StateInvalidated, null);
    failure = null;
    endless();
    const asked = new DeferredResponse();
    context.answerModule(branch, () => asked.promise);
    context.emit(EventName.BranchPushed, app.toJson());
    listed.resolve(new PushedRepositoryList([]).toJson());

    await Wait.until(() => expect([timer.pending, context.requestCount(branch)]).toEqual([0, 1]));
    context.answer(MethodName.PushedRepositoryList, () => new PushedRepositoryList([]).toJson());
    context.emit(EventName.StateInvalidated, null);
    answer = new HostPullRequestHeads([headOf(1, "one")], false);
    const readSiteAsync = async (count: number): Promise<void> => {
      context.emit(EventName.BranchPushed, site.toJson());
      await Wait.until(() => expect(sent.filter(t => t.path === site.path).length).toBe(count));
    };
    await readSiteAsync(1);
    asked.resolve(new BranchPullRequest(null, []).toJson());
    await readSiteAsync(2);

    expect([context.requestCount(branch), context.requestCount("teamrun.pushedRepositoryList")]).toEqual([1, 3]);
  });

  it("reads no more pages and sends nothing for a repository forgotten while its first page is read", async () => {
    repositories = [app, site];
    const page = new DeferredResponse();
    context.answerModule(heads, (parameters: JsonValue) => PullRequestHeadsQuery.fromJson(parameters).path === app.path ? page.promise
      : new HostPullRequestHeads([headOf(1, "one")], false).toJson());
    const readSiteAsync = async (count: number): Promise<void> => {
      context.emit(EventName.BranchPushed, site.toJson());
      await Wait.until(() => expect(sent.filter(t => t.path === site.path).length).toBe(count));
    };
    await pushed.startAsync();
    await Wait.until(() => expect(sent.length).toBe(1));
    repositories = [site];
    context.emit(EventName.StateInvalidated, null);
    await readSiteAsync(2);
    page.resolve(fullList().toJson());
    await readSiteAsync(3);

    expect([context.requestCount(heads), sent.filter(t => t.path === app.path).length]).toEqual([4, 0]);
  });

  it("keeps an open pull request it found by its branch while later reads ask about other branches, and lets it go once it is closed", async () => {
    endless();
    let left: readonly string[] = ["late"];
    context.answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch(left, []).toJson());
    const states: boolean[] = [];
    pushed.onRead(() => states.push(pushed.readsOf(app).open?.has(300) === true));
    const readAsync = async (branches: readonly string[]): Promise<void> => {
      left = branches;
      const count = states.length;
      context.emit(EventName.BranchPushed, app.toJson());
      await Wait.until(() => expect(states.length).toBe(count + 1));
    };

    await readAsync(["late"]);
    await readAsync(["merged"]);
    context.answerModule(branch, () => new BranchPullRequest(null, []).toJson());
    await readAsync(["late"]);

    expect(states).toEqual([true, true, false]);
  });

  it("lists the repositories again when one goes while the first list is read, and asks only about those of the newest list", async () => {
    const [older, newer] = [new DeferredResponse(), new DeferredResponse()];
    context.answer(MethodName.PushedRepositoryList, () => older.promise);
    const starting = pushed.startAsync();
    context.answer(MethodName.PushedRepositoryList, () => newer.promise);
    context.emit(EventName.StateInvalidated, null);

    newer.resolve(new PushedRepositoryList([site]).toJson());
    await Wait.until(() => expect(sent.map(t => t.path)).toEqual([site.path]));
    older.resolve(new PushedRepositoryList([app, site]).toJson());
    await starting;
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.pending).toBe(1);
    });

    expect([context.requestCount("teamrun.pushedRepositoryList"), context.requestCount(heads)]).toEqual([2, 1]);
  });

  it("doesn't list the repositories again while it knows none", async () => {
    repositories = [];
    await pushed.startAsync();

    context.emit(EventName.StateInvalidated, null);

    expect(context.requestCount("teamrun.pushedRepositoryList")).toBe(1);
  });

  it("asks once more when pushes come while it asks, no sooner than five minutes after a reply, and at once after a push", async () => {
    await pushed.startAsync();
    context.emit(EventName.BranchPushed, app.toJson());
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(sent.length).toBe(2));

    timer.time += 60_000;
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.waits).toEqual([1_800_000, 240_000]);
    });
    context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m2"));
    expect(timer.waits).toEqual([1_800_000, 240_000]);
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

  it("forgets what the former account saw, a late answer too, when another account signs in", async () => {
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).open?.size).toBe(2));
    const late = new DeferredResponse();
    context.answerModule(heads, () => late.promise);
    context.emit(EventName.BranchPushed, app.toJson());
    context.answerModule(heads, () => {
      throw PullRequestSamples.failure("Not Found");
    });
    signIn(HostSignIn.signedIn(new HostAccount("bob", null, null, ["repo"])));
    expect(pushed.readsOf(app).open).toBeNull();
    const count = sent.length;
    late.resolve(answer.toJson());

    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("Not Found"));
    expect([pushed.readsOf(app).open, sent.length]).toEqual([null, count]);
  });

  it("forgets what a second account saw, a late answer too, once it signs out, and has no list of a repository nobody is signed in for", async () => {
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("ada", "bob"));
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).open?.size).toBe(2));
    const late = new DeferredResponse();
    context.answerModule(heads, () => late.promise);
    context.emit(EventName.BranchPushed, app.toJson());
    context.answerModule(heads, () => HostPullRequestHeads.signedOut().toJson());
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("ada"));
    expect(pushed.readsOf(app).open).toBeNull();
    const count = sent.length;
    late.resolve(answer.toJson());
    const text = "Sign in to GitHub to see the pull requests of noldova-com/app";
    await Wait.until(() => expect(pushed.readsOf(app).failure).toBe(text));
    expect([pushed.readsOf(app).open, sent.length]).toEqual([null, count]);

    context.answerModule(heads, () => answer.toJson());
    pushed.readAgain(app);
    await Wait.until(() => expect([pushed.readsOf(app).open?.size, pushed.readsOf(app).failure]).toEqual([2, null]));
    context.answerModule(heads, () => HostPullRequestHeads.signedOut().toJson());
    pushed.readAgain(app);
    await Wait.until(() => expect([pushed.readsOf(app).open, pushed.readsOf(app).failure]).toEqual([null, text]));
  });

  it("drops the list of a repository GitHub no longer shows and says so, unlike one without open pull requests", async () => {
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).open?.size).toBe(2));
    const count = sent.length;
    context.answerModule(heads, () => HostPullRequestHeads.unseen().toJson());
    pushed.readAgain(app);
    await Wait.until(() => expect([pushed.readsOf(app).open, pushed.readsOf(app).failure])
      .toEqual([null, "GitHub doesn't show noldova-com/app to the sign-in it's read with"]));
    expect(sent.length).toBe(count);

    context.answerModule(heads, () => new HostPullRequestHeads([], false).toJson());
    pushed.readAgain(app);
    await Wait.until(() => expect([pushed.readsOf(app).open?.size, pushed.readsOf(app).failure]).toEqual([0, null]));
  });

  it("reads at once for another account that signs in during a rate limit, and takes no limit from the former account's late answer", async () => {
    const limited = new RuntimeRequestException(FailureCode.Internal, "limited", { [HostingNames.rateLimitedUntilDetail]: timer.time + 900_000 });
    failure = limited;
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("limited"));
    const late = new DeferredResponse();
    context.answerModule(heads, () => late.promise);
    signIn(HostSignIn.signedIn(new HostAccount("bob", null, null, ["repo"])));
    expect(context.requestCount(heads)).toBe(2);

    context.answerModule(heads, () => answer.toJson());
    signIn(HostSignIn.signedIn(new HostAccount("cid", null, null, ["repo"])));
    late.reject(limited);
    await Wait.until(() => expect(context.lines.filter(t => t.includes("limited")).length).toBe(2));
    await Wait.until(() => expect(pushed.readsOf(app).open?.size).toBe(2));
    const other = pushed.readsOf(site);
    await Wait.until(() => expect([other.open?.size, other.failure]).toEqual([2, null]));
  });

  it("gives a repository first asked for during a rate limit the limit as its failure, tells who listens, and reads it once the limit ends", async () => {
    failure = new RuntimeRequestException(FailureCode.Internal, "limited", { [HostingNames.rateLimitedUntilDetail]: timer.time + 900_000 });
    await pushed.startAsync();
    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("limited"));
    const heard: (string | null)[] = [];
    pushed.onRead(() => heard.push(pushed.readsOf(site).failure));

    const entry = pushed.readsOf(site);
    const text = "Couldn't read the open pull requests of noldova-com/site for the pushed branches: limited";
    expect([entry.open, entry.failure, context.requestCount(heads)]).toEqual([null, text, 1]);
    await Wait.until(() => expect(heard).toEqual([text]));

    failure = null;
    timer.time += 900_000;
    timer.fire();
    await Wait.until(() => expect([entry.open?.size, entry.failure]).toEqual([2, null]));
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

  it("tells who listens after each read which pull requests are open, and reads a repository it's asked for once", async () => {
    let reads = 0;
    const release = pushed.onRead(() => reads++);
    const entry = pushed.readsOf(app);
    expect([entry.open, pushed.readsOf(app)]).toEqual([null, entry]);

    await Wait.until(() => expect(reads).toBe(1));
    expect([[...entry.open ?? []], entry.failure, context.requestCount(heads)]).toEqual([[1, 2], null, 1]);
    release();
    failure = PullRequestSamples.failure("offline");
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(entry.failure).toBe("Couldn't read the open pull requests of noldova-com/app for the pushed branches: offline"));
    expect([[...entry.open ?? []], reads]).toEqual([[1, 2], 1]);
  });

  it("sends nothing more when none of the pushes left has an open pull request", async () => {
    endless();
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
    await Wait.until(() => expect([sent.length, timer.pending]).toEqual([2, 1]));
    const waits = timer.waits.length;

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson());
    signIn(HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device", Date.parse("2026-11-20T10:00:00.000Z"))));

    expect([timer.pending, timer.waits.length, context.requestCount(heads)]).toEqual([1, waits, 2]);
  });

  it("asks nothing while the window is hidden after a push, a reply or a failed read, and once for each repository when it shows", async () => {
    repositories = [app, site];
    await pushed.startAsync();
    await Wait.until(() => expect(sent.length).toBe(2));
    await Wait.until(() => {
      context.emit(EventName.MessageUpdated, PullRequestSamples.replyEnded("c1", "m1"));
      expect(timer.pending).toBe(2);
    });
    timer.hidden = true;
    timer.fire();
    context.emit(EventName.BranchPushed, app.toJson());
    context.emit(EventName.BranchPushed, app.toJson());
    expect([context.requestCount(heads), timer.pending]).toEqual([2, 0]);

    failure = PullRequestSamples.failure("offline");
    timer.show();
    await Wait.until(() => expect(timer.waits.filter(t => t === 120_000)).toHaveLength(2));
    expect(context.requestCount(heads)).toBe(4);
    failure = null;
    timer.hidden = true;
    timer.fire();
    expect([context.requestCount(heads), timer.pending]).toEqual([4, 0]);

    timer.show();
    await Wait.until(() => expect(sent.length).toBe(4));
    timer.show();
    expect(context.requestCount(heads)).toBe(6);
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

  it("sends nothing more for an account that signed out while the engine was told of a page", async () => {
    const told = new DeferredResponse();
    context.answer(MethodName.PullRequestsOpen, () => told.promise);
    await pushed.startAsync();
    await Wait.until(() => expect(context.count(MethodName.PullRequestsOpen)).toBe(1));
    answer = HostPullRequestHeads.signedOut();
    signIn(HostSignIn.signedOut());
    told.resolve(leftOf());

    await Wait.until(() => expect(pushed.readsOf(app).failure).toContain("noldova-com/app"));
    expect([sent, context.count(MethodName.PullRequestsOpen)]).toEqual([[], 1]);
  });

  it("lets a fault of its own through when it reads which pull requests ended", async () => {
    const rejections = UnhandledRejections.catch();
    try {
      context.answer(MethodName.PullRequestsOpen, t => PullRequestsOpenParams.fromJson(t).isWhole ? PullRequestSamples.fault() : leftOf());

      await pushed.startAsync();

      await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      rejections.stop();
    }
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
