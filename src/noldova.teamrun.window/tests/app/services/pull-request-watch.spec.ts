/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, DeviceCode, HostChanges, HostCheck, HostingNames, HostItem, HostPerson, HostReference, HostSignIn,
  ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";
import type { JsonValue } from "@noldova/context.json";

import { HostEventKind } from "../../../src/app/enums/host-event-kind";
import type { IHostEvents } from "../../../src/app/interfaces/i-host-events";
import type { IHostEventsListener } from "../../../src/app/interfaces/i-host-events-listener";
import { HostEventKey } from "../../../src/app/models/host-event-key";
import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { PolledHostEvents } from "../../../src/app/services/polled-host-events";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { Wait } from "../../fixtures/wait.fixture";

class RecordingHostEvents implements IHostEvents {
  public covered: boolean = false;
  public readonly watched: string[] = [];
  public readonly listeners: Map<string, IHostEventsListener> = new Map();

  public covers(): boolean {
    return this.covered;
  }

  public watch(host: string, path: string, listener: IHostEventsListener): void {
    this.watched.push(`+${host}/${path}`);
    this.listeners.set(`${host}/${path}`, listener);
  }

  public unwatch(host: string, path: string): void {
    this.watched.push(`-${host}/${path}`);
    this.listeners.delete(`${host}/${path}`);
  }
}

describe("PullRequestWatch", () => {
  const method = "git-github.readBranchPullRequest";
  const feature = new PullRequestBranch("github.com", "noldova-com/app", "feature");
  const other = new PullRequestBranch("github.com", "noldova-com/site", "fix");
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let events: RecordingHostEvents;
  let watch: PullRequestWatch;
  let state: ReferenceState;
  let checks: readonly HostCheck[];
  let failure: Error | null;

  const itemOf = (number: number): HostItem =>
    new HostItem(new HostReference("git-github", "noldova-com", "app", number), ReferenceKind.PullRequest, state, `Change ${number}`,
      `https://github.com/noldova-com/app/pull/${number}`, new HostPerson("dev", null, null), Date.parse("2026-11-20T09:00:00.000Z"),
      state === ReferenceState.Merged ? Date.parse("2026-11-20T10:00:00.000Z") : null, 0, new HostChanges(3, 1, 2, "feature", "main", "a".repeat(40)));
  const reads = (): readonly string[] => context.requests.filter(t => t.method === method).map(t => BranchQuery.fromJson(t.parameters).branch);

  beforeEach(() => {
    state = ReferenceState.Open;
    checks = [new HostCheck("build", CheckState.Succeeded, null)];
    failure = null;
    timer = new ManualPullRequestTimer();
    events = new RecordingHostEvents();
    context = new FakeWindowPartContext().answerModule(method, (parameters: JsonValue) => {
      if (!Object.isNull(failure))
        throw failure;
      return BranchQuery.fromJson(parameters).branch === "feature" ? new BranchPullRequest(itemOf(7), checks).toJson()
        : new BranchPullRequest(null, []).toJson();
    });
    watch = new PullRequestWatch(context, events, timer);
  });

  afterEach(() => {
    watch.stop();
  });

  it("reads a branch once for every chat that follows it and asks for the pull request's own head, not the folder's", async () => {
    const first = watch.follow(feature);
    const second = watch.follow(feature);

    await Wait.until(() => expect(first()?.pullRequest?.item.title).toBe("Change 7"));
    expect(second()).toBe(first());
    expect(reads()).toEqual(["feature"]);
    expect(context.requests[0]?.parameters).toEqual(new BranchQuery("github.com", "noldova-com/app", "feature", null).toJson());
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
    expect(reads()).toEqual(["feature", "feature", "feature", "feature"]);
  });

  it("reads a branch with no pull request every five minutes and a repository the relay covers only as a safety read", async () => {
    watch.follow(other);
    await Wait.until(() => expect(timer.waits).toEqual([300_000]));

    events.covered = true;
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([300_000, 600_000]));
  });

  it("keeps the last pull request on a failed read and waits twice as long after each failure, up to half an hour", async () => {
    const read = watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000]));

    failure = new Error("offline");
    timer.fire();
    await Wait.until(() => expect(read()?.failure).toBe("offline"));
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

  it("waits for every branch until GitHub's rate limit resets once one read finds it used up", async () => {
    watch.follow(feature);
    await Wait.until(() => expect(timer.waits).toEqual([180_000]));
    failure = new RuntimeRequestException("Unavailable", "limit", { [HostingNames.rateLimitedUntilDetail]: timer.time + 2_400_000 });
    timer.fire();
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 2_400_000]));

    failure = null;
    watch.follow(other);
    await Wait.until(() => expect(timer.waits).toEqual([180_000, 2_400_000, 2_400_000]));
  });

  it("watches each repository once while a branch in it is followed, reads fresh the branches a notice names, and all on its host on reconnect", async () => {
    const third = new PullRequestBranch("github.com", "noldova-com/app", "next");
    watch.follow(feature);
    watch.follow(third);
    watch.follow(other);
    await Wait.until(() => expect(reads()).toEqual(["feature", "next", "fix"]));
    expect(events.watched).toEqual(["+github.com/noldova-com/app", "+github.com/noldova-com/site"]);
    const listener = events.listeners.get("github.com/noldova-com/app");
    const fresh = (): readonly string[] => context.requests.filter(t => t.method === method).map(t => BranchQuery.fromJson(t.parameters))
      .filter(t => t.isFresh).map(t => t.branch);

    listener?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.Checks, 7, "a".repeat(40)));
    await Wait.until(() => expect(fresh()).toEqual(["feature", "next"]));
    listener?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.PullRequest, 8, null));
    listener?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.Push, null, "b".repeat(40)));
    listener?.noticed(new HostEventKey("gitlab.com", "noldova-com/app", HostEventKind.Push, null, null));
    await Wait.until(() => expect(fresh()).toEqual(["feature", "next", "next", "next"]));
    listener?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.Checks, 7, "c".repeat(40)));
    listener?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.PullRequest, 7, "c".repeat(40)));
    await Wait.until(() => expect(fresh()).toEqual(["feature", "next", "next", "next", "next", "feature", "next"]));
    listener?.reconnected("gitlab.com");
    listener?.reconnected("github.com");
    await Wait.until(() => expect(fresh().length).toBe(10));
    expect(Object.values(HostEventKind)).toEqual(["PullRequest", "Checks", "Push"]);

    watch.unfollow(third);
    watch.unfollow(feature);
    watch.unfollow(feature);
    expect(events.watched).toEqual(["+github.com/noldova-com/app", "+github.com/noldova-com/site", "-github.com/noldova-com/app"]);
    watch.stop();
    expect(events.watched.at(-1)).toBe("-github.com/noldova-com/site");
  });

  it("reads every branch again on sign-in, not while signing in, and stops once no chat follows", async () => {
    watch.follow(feature);
    watch.follow(other);
    await Wait.until(() => expect(reads()).toEqual(["feature", "fix"]));

    context.emitModule("git-github.signInChanged", HostSignIn.signedOut().toJson());
    await Wait.until(() => expect(reads().length).toBe(4));
    context.emitModule("git-github.signInChanged", HostSignIn.waiting(new DeviceCode("WDJB-MJHT", "https://github.com/login/device",
      Date.parse("2026-11-20T10:00:00.000Z"))).toJson());

    watch.unfollow(feature);
    watch.unfollow(other);
    expect(timer.pending).toBe(0);
    watch.readAll();
    expect(reads().length).toBe(4);
  });

  it("reads fresh a branch a notice names before its first read ends, and says why a read failed when it fails without an error", async () => {
    let answer: (value: JsonValue) => void = () => undefined;
    context.answerModule(method, () => new Promise<JsonValue>(resolve => {
      answer = resolve;
    }));
    const read = watch.follow(feature);
    await Wait.until(() => expect(reads()).toEqual(["feature"]));

    context.answerModule(method, () => Promise.reject("offline"));
    events.listeners.get("github.com/noldova-com/app")?.noticed(new HostEventKey("github.com", "noldova-com/app", HostEventKind.Checks, 7, null));
    await Wait.until(() => expect(read()?.failure).toBe("offline"));
    answer(new BranchPullRequest(itemOf(7), checks).toJson());
    expect(reads()).toEqual(["feature", "feature"]);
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

  it("polls without notices by default", () => {
    const polled = new PolledHostEvents();
    polled.watch();
    polled.unwatch();

    expect(polled.covers()).toBe(false);
  });
});
