/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostAccount, HostingNames, type HostItem, HostItemList, HostReference, HostReferenceList, HostSignIn,
  ReferenceState } from "@noldova/git.hosting.protocol";
import { EventName, IssuesSettleParams, MethodName, TeammateIssue, TeammateIssueList } from "@noldova/teamrun.protocol";

import type { OpenIssueList } from "../../../src/app/models/open-issue-list";
import { TeammateOpenIssues } from "../../../src/app/services/teammate-open-issues";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("TeammateOpenIssues", () => {
  const signInMethod = "git-github.readSignIn";
  const togetherMethod = "git-github.readReferences";
  const aloneMethod = "git-github.readReference";
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let lists: TeammateOpenIssues;
  let issues: readonly TeammateIssue[];
  let items: Map<number, HostItem>;
  let signIn: HostSignIn;

  const named = (number: number, teammateId: string = "t1", path: string = "noldova-com/app", host: string = "github.com",
    namedAt: string = "2026-12-26T08:00:00.000Z"): TeammateIssue => new TeammateIssue(teammateId, host, path, number, namedAt);
  const shown = (list: Signal<OpenIssueList>): readonly number[] => list().items.map(t => t.reference.number);
  const askedTogether = (): readonly (readonly number[])[] => context.requests.filter(t => t.method === togetherMethod)
    .map(t => HostReferenceList.fromJson(t.parameters).references.map(u => u.number));
  const askedAlone = (): readonly number[] => context.requests.filter(t => t.method === aloneMethod).map(t => HostReference.fromJson(t.parameters).number);
  const settled = (): readonly string[] => context.allParametersOf(MethodName.IssuesSettle).map(t => IssuesSettleParams.fromJson(t))
    .map(t => `${t.path} ${t.numbers.join("+")}`);
  const changed = (event: EventName = EventName.TeammateIssuesChanged): void => context.emit(event, null);
  const accountOf = (login: string): HostSignIn => HostSignIn.signedIn(new HostAccount(login, null, null, ["repo"]));
  const limited = (until: number): RuntimeRequestException => new RuntimeRequestException(FailureCode.Unavailable, "The rate limit is used up.",
    { [HostingNames.rateLimitedUntilDetail]: until });
  const readAsync = async (list: Signal<OpenIssueList>): Promise<void> => Wait.until(() => expect(list().isPending).toBe(false));

  beforeEach(() => {
    issues = [named(1), named(2)];
    items = new Map([1, 2, 3].map(t => [t, PullRequestSamples.issue("app", t)]));
    signIn = accountOf("dev");
    context = new FakeWindowPartContext()
      .answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson())
      .answer(MethodName.IssuesSettle, () => null)
      .answerModule(signInMethod, () => signIn.toJson())
      .answerModule(togetherMethod, t => new HostItemList(HostReferenceList.fromJson(t).references.flatMap(u => {
        const item = items.get(u.number);
        return Object.isUndefined(item) ? [] : [item];
      })).toJson())
      .answerModule(aloneMethod, () => null);
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    timer = new ManualPullRequestTimer();
    lists = new TeammateOpenIssues(context, timer);
  });

  afterEach(() => {
    lists.stop();
  });

  it("lists the open issues of each followed teammate, asked of the host together", async () => {
    issues = [named(1), named(2), named(3, "t2"), named(9, "t3")];
    const first = lists.follow("t1");
    const second = lists.follow("t2");

    expect([first().isPending, first().items]).toEqual([true, []]);
    await readAsync(first);
    await readAsync(second);
    expect([shown(first), shown(second)]).toEqual([[1, 2], [3]]);
    expect([askedTogether(), askedAlone(), settled()]).toEqual([[[1, 2, 3]], [], []]);
    expect(lists.listOf("t1", new Set(["github.com/noldova-com/lib"])).items).toEqual([]);
    expect(lists.listOf("t1", new Set(["github.com/noldova-com/app"])).items).toHaveLength(2);
    expect(lists.listOf("t3").isPending).toBe(true);
  });

  it("asks again after five minutes, tells the engine which issues are closed or are pull requests, and doesn't read those again until they are named again",
    async () => {
      const list = lists.follow("t1");
      await readAsync(list);
      await Wait.until(() => expect(timer.waits).toEqual([300_000]));
      items.set(1, PullRequestSamples.issue("app", 1, ReferenceState.ClosedDone));
      items.set(2, PullRequestSamples.item("app", 2, ReferenceState.Open));

      timer.time += 300_000;
      timer.fire();
      await Wait.until(() => expect(settled()).toEqual(["noldova-com/app 1+2"]));
      await Wait.until(() => expect(shown(list)).toEqual([]));
      expect(timer.pending).toBe(0);

      items.set(1, PullRequestSamples.issue("app", 1));
      issues = [named(1, "t1", "noldova-com/app", "github.com", "2026-12-26T09:00:00.000Z"), named(2)];
      changed();
      await Wait.until(() => expect(shown(list)).toEqual([1]));
      expect(askedTogether()).toEqual([[1, 2], [1, 2], [1]]);
    });

  it("reads an issue the host leaves out by itself, and one it doesn't show again after 30 minutes", async () => {
    items.delete(1);
    items.delete(2);
    context.answerModule(aloneMethod, t => HostReference.fromJson(t).number === 2 ? PullRequestSamples.issue("app", 2).toJson() : null);
    const list = lists.follow("t1");
    await readAsync(list);

    expect([shown(list), list().failures, askedAlone()]).toEqual([[2], [], [1, 2]]);
    issues = [named(1)];
    changed();
    await Wait.until(() => expect(timer.waits.at(-1)).toBe(1_800_000));
  });

  it("reads issues of another host than github.com one by one", async () => {
    issues = [named(4, "t1", "team/tool", "git.example.com")];
    context.answerModule(aloneMethod, () => PullRequestSamples.issue("tool", 4).toJson());
    const list = lists.follow("t1");
    await readAsync(list);

    expect([shown(list), askedTogether(), askedAlone()]).toEqual([[4], [], [4]]);
  });

  it("says which repository's issues couldn't be read, keeps those it knew, and reads them again when asked", async () => {
    const list = lists.follow("t1");
    await readAsync(list);
    context.answerModule(togetherMethod, () => {
      throw PullRequestSamples.failure("offline");
    });
    timer.time += 300_000;
    timer.fire();

    await Wait.until(() => expect(list().failures).toEqual(["Couldn't read the issues of noldova-com/app: offline"]));
    expect(shown(list)).toEqual([1, 2]);
    expect(context.lines).toEqual(["Couldn't read the issues of noldova-com/app: offline"]);
    expect(list().withoutFailures().failures).toEqual([]);
    context.answerModule(togetherMethod, () => new HostItemList([PullRequestSamples.issue("app", 1)]).toJson())
      .answerModule(aloneMethod, () => null);
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([list().failures, shown(list)]).toEqual([[], [1]]));
  });

  it("asks nothing of a host whose limit is used up until it is over, not for an issue named meanwhile either", async () => {
    const until = timer.time + 60_000;
    issues = [named(4, "t1", "team/tool", "git.example.com"), named(5, "t1", "team/tool", "git.example.com")];
    context.answerModule(aloneMethod, () => {
      throw limited(until);
    });
    const list = lists.follow("t1");
    await readAsync(list);
    expect([list().failures, askedAlone()]).toEqual([["Couldn't read the issues of team/tool: The rate limit is used up."], [4]]);

    issues = [...issues, named(6, "t1", "team/tool", "git.example.com")];
    changed();
    await Wait.until(() => expect(context.count(MethodName.TeammateIssueList)).toBe(2));
    await readAsync(list);
    expect([askedAlone(), timer.waits.at(-1)]).toEqual([[4], 60_000]);
    context.answerModule(aloneMethod, t => PullRequestSamples.issue("tool", HostReference.fromJson(t).number).toJson());
    timer.time = until;
    timer.fire();
    await Wait.until(() => expect([...shown(list)].sort()).toEqual([5, 6]));
  });

  it("waits while the window is hidden and reads once it is shown", async () => {
    timer.hide();
    const list = lists.follow("t1");
    await Wait.until(() => expect(context.count(MethodName.TeammateIssueList)).toBe(1));
    await Wait.until(() => expect(context.requestCount(signInMethod)).toBeGreaterThan(0));
    expect([askedTogether(), list().isPending]).toEqual([[], true]);

    timer.show();
    await readAsync(list);
    timer.show();
    expect(askedTogether()).toEqual([[1, 2]]);
  });

  it("starts over when another account signs in, not when the same one does, and lists nothing while signed out", async () => {
    context.emitModule("git-github.signInChanged", signIn.toJson());
    const list = lists.follow("t1");
    await readAsync(list);
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(list().isPending).toBe(false));
    expect(askedTogether()).toEqual([[1, 2]]);

    signIn = accountOf("other");
    items.delete(1);
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(shown(list)).toEqual([2]));
    signIn = HostSignIn.signedOut();
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect([list().isPending, list().items]).toEqual([false, []]));
  });

  it("lists again after each change that can give a teammate an issue, once more for a change during a read, and not for nobody", async () => {
    changed();
    expect(context.count(MethodName.TeammateIssueList)).toBe(0);
    const answer = new DeferredResponse();
    context.answer(MethodName.TeammateIssueList, () => answer.promise);
    const list = lists.follow("t1");
    lists.follow("t1");
    changed(EventName.BranchPushed);
    changed(EventName.TeammatePullRequestsChanged);
    expect(context.count(MethodName.TeammateIssueList)).toBe(1);
    answer.resolve(new TeammateIssueList([]).toJson());
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson());
    await Wait.until(() => expect(shown(list)).toEqual([1, 2]));
    expect(context.count(MethodName.TeammateIssueList)).toBe(2);

    lists.unfollow("t1");
    expect(timer.pending).toBe(1);
    lists.unfollow("t1");
    lists.unfollow("t1");
    expect(timer.pending).toBe(0);
    changed(EventName.StateResyncRequested);
    expect(context.count(MethodName.TeammateIssueList)).toBe(2);
  });

  it("says why the engine's list couldn't be read, keeps what it had, and reads it when asked", async () => {
    context.fail(MethodName.TeammateIssueList, "closed");
    const list = lists.follow("t1");
    await Wait.until(() => expect([list().failures, list().isPending]).toEqual([["Couldn't read the teammates' issues: closed"], false]));
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson());
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([list().failures, shown(list)]).toEqual([[], [1, 2]]));

    context.fail(MethodName.TeammateIssueList, "closed");
    changed();
    await Wait.until(() => expect([list().failures, shown(list)]).toEqual([["Couldn't read the teammates' issues: closed"], [1, 2]]));
  });

  it("logs that the engine couldn't keep which issues are closed, and tells it again at the next read", async () => {
    items.set(1, PullRequestSamples.issue("app", 1, ReferenceState.ClosedDone));
    context.fail(MethodName.IssuesSettle, "busy");
    const list = lists.follow("t1");
    await readAsync(list);
    expect(context.lines).toEqual(["Couldn't save which issues of noldova-com/app are closed: busy"]);

    context.answer(MethodName.IssuesSettle, () => null);
    timer.time += 300_000;
    timer.fire();
    await Wait.until(() => expect(settled()).toEqual(["noldova-com/app 1", "noldova-com/app 1"]));
  });

  it("lets a fault of its own through, in the engine's list, the host's answer and the engine's note", async () => {
    const rejections = UnhandledRejections.catch();
    try {
      context.answer(MethodName.TeammateIssueList, PullRequestSamples.fault);
      lists.follow("t1");
      await Wait.until(() => expect(rejections.reasons).toHaveLength(1));
      context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson()).answerModule(togetherMethod, PullRequestSamples.fault);
      changed();
      await Wait.until(() => expect(rejections.reasons).toHaveLength(2));
      lists.stop();
      items.set(1, PullRequestSamples.issue("app", 1, ReferenceState.ClosedDone));
      context.answerModule(togetherMethod, () => new HostItemList([...items.values()].slice(0, 2)).toJson())
        .answer(MethodName.IssuesSettle, PullRequestSamples.fault);
      lists = new TeammateOpenIssues(context, timer);
      lists.follow("t1");
      await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true, true, true]));
    }
    finally {
      rejections.stop();
    }
  });

  it("gives a window one list, and a new one after it is let go", () => {
    const first = TeammateOpenIssues.of(context);

    expect(TeammateOpenIssues.of(context)).toBe(first);
    TeammateOpenIssues.release(context);
    TeammateOpenIssues.release(context);
    expect(TeammateOpenIssues.of(context)).not.toBe(first);
    TeammateOpenIssues.release(context);
  });
});
