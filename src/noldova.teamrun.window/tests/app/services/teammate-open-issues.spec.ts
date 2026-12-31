/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostAccount, HostingNames, type HostItem, HostItemList, HostReference, HostReferenceList, HostSignIn,
  ReferenceState } from "@noldova/git.hosting.protocol";
import { ErrorCode, EventName, MethodName, TeammateIssue, TeammateIssueGiveParams, TeammateIssueList, UnreadCommits } from "@noldova/teamrun.protocol";

import { IssueAddress } from "../../../src/app/models/issue-address";
import type { OpenIssueList } from "../../../src/app/models/open-issue-list";
import { TeammateOpenIssues } from "../../../src/app/services/teammate-open-issues";
import { Resources } from "../../../src/resources";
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
    newestAt: string = "2026-12-26T08:00:00.000Z"): TeammateIssue => new TeammateIssue(teammateId, host, path, number, "2026-12-26T08:00:00.000Z", newestAt);
  const newer = (number: number): TeammateIssue => named(number, "t1", "noldova-com/app", "github.com", "2026-12-26T09:00:00.000Z");
  const close = (number: number): void => {
    items.set(number, PullRequestSamples.issue("app", number, ReferenceState.ClosedDone));
  };
  const nameMany = (): void => {
    issues = Array.from({ length: HostReferenceList.maximumReferences + 1 }, (_, index) => named(index + 1));
    items = new Map(issues.map(t => [t.number, PullRequestSamples.issue("app", t.number)]));
  };
  const together = (parameters: JsonValue): JsonValue => new HostItemList(HostReferenceList.fromJson(parameters).references.flatMap(t => {
    const item = items.get(t.number);
    return Object.isUndefined(item) ? [] : [item];
  })).toJson();
  const shown = (list: Signal<OpenIssueList>): readonly number[] => list().items.map(t => t.reference.number);
  const askedTogether = (): readonly (readonly number[])[] => context.requests.filter(t => t.method === togetherMethod)
    .map(t => HostReferenceList.fromJson(t.parameters).references.map(u => u.number));
  const askedAlone = (): readonly number[] => context.requests.filter(t => t.method === aloneMethod).map(t => HostReference.fromJson(t.parameters).number);
  const settled = (): readonly string[] => context.allParametersOf(MethodName.IssuesSettle).map(t => TeammateIssueList.fromJson(t).issues)
    .map(t => `${[...new Set(t.map(u => u.path))].join()} ${t.map(u => u.number).join("+")}`);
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
      .answerModule(togetherMethod, together)
      .answerModule(aloneMethod, () => null);
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    timer = new ManualPullRequestTimer();
    lists = new TeammateOpenIssues(context, timer);
  });

  afterEach(() => {
    lists.stop();
  });

  it("knows the open issue a teammate last worked on once it's read, and none while signed out", async () => {
    issues = [named(1), newer(2), named(3, "t1", "noldova-com/app", "github.com", "2026-12-26T10:00:00.000Z"), named(1, "t2")];
    close(3);
    const list = lists.follow("t1");
    const before = lists.currentOf("t1");
    await readAsync(list);
    expect([before, lists.currentOf("t1")?.reference.number, lists.currentOf("t3"), lists.currentOf(null)]).toEqual([null, 2, null, null]);
    signIn = HostSignIn.signedOut();
    context.emitModule("git-github.signInChanged", signIn.toJson());

    await Wait.until(() => expect(lists.currentOf("t1")).toBeNull());
  });

  it("shows an issue given to a teammate at once, without asking the host again, and drops one taken away", async () => {
    context.answer(MethodName.TeammateIssueGive, t => {
      const { teammateId } = TeammateIssueGiveParams.fromJson(t);
      issues = Object.isNull(teammateId) ? issues.filter(u => u.number !== 1) : [...issues, named(3, teammateId)];
      return null;
    });
    const list = lists.follow("t1");
    await readAsync(list);
    const address = new IssueAddress("github.com", "noldova-com/app", 3);

    changed();
    await lists.giveAsync(address, "t1", PullRequestSamples.issue("app", 3), lists.listed);
    expect([shown(list), askedTogether(), askedAlone()]).toEqual([[1, 2, 3], [[1, 2]], []]);
    await lists.takeAsync(new IssueAddress("github.com", "noldova-com/app", 1), "t1");

    expect(shown(list)).toEqual([2, 3]);
    expect(context.allParametersOf(MethodName.TeammateIssueGive)).toEqual([
      { issue: "https://github.com/noldova-com/app/issues/3", teammateId: "t1", seenTeammateId: null },
      { issue: "https://github.com/noldova-com/app/issues/1", teammateId: null, seenTeammateId: "t1" }]);
  });

  it("says who had an issue in the list a change was chosen in, and reads the list again when another teammate has it by then", async () => {
    issues = [named(1, "t2", "Noldova-com/App"), named(2)];
    const lost = new RuntimeRequestException(ErrorCode.Conflict, "Bob got it in the meantime.");
    context.answer(MethodName.TeammateIssueGive, () => {
      issues = [named(1, "t3"), named(2, "t3")];
      return Promise.reject(lost);
    });
    const list = lists.follow("t1");
    await readAsync(list);
    const seen = lists.listed;

    await expect(lists.takeAsync(new IssueAddress("github.com", "noldova-com/app", 2), "t1")).rejects.toBe(lost);
    const after = shown(list);
    await expect(lists.giveAsync(new IssueAddress("github.com", "noldova-com/app", 1), "t1", PullRequestSamples.issue("app", 1), seen)).rejects.toBe(lost);

    expect(after).toEqual([]);
    expect(context.allParametersOf(MethodName.TeammateIssueGive).map(t => TeammateIssueGiveParams.fromJson(t).seenTeammateId)).toEqual(["t1", "t2"]);
  });

  it("doesn't read the list again after another failure", async () => {
    await readAsync(lists.follow("t1"));
    const before = context.count(MethodName.TeammateIssueList);
    context.fail(MethodName.TeammateIssueGive, "closed");

    await expect(lists.takeAsync(new IssueAddress("github.com", "noldova-com/app", 1), "t1")).rejects.toThrow("closed");

    expect(context.count(MethodName.TeammateIssueList)).toBe(before);
  });

  it("shows an issue given while the engine's list is read, without asking the host again", async () => {
    const list = lists.follow("t1");
    await readAsync(list);
    const answer = new DeferredResponse();
    context.answer(MethodName.TeammateIssueList, () => answer.promise);
    changed();
    context.answer(MethodName.TeammateIssueGive, () => {
      context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([...issues, named(3)]).toJson());
      return null;
    });

    const giving = lists.giveAsync(new IssueAddress("github.com", "noldova-com/app", 3), "t1", PullRequestSamples.issue("app", 3), lists.listed);
    await Wait.until(() => expect(context.count(MethodName.TeammateIssueGive)).toBe(1));
    answer.resolve(new TeammateIssueList(issues).toJson());
    await giving;

    expect([shown(list), askedTogether(), askedAlone()]).toEqual([[1, 2, 3], [[1, 2]], []]);
  });

  it("lists an issue of a chat's repository also when its name is written in other letter case", async () => {
    issues = [named(1, "t1", "Noldova-com/App")];
    await readAsync(lists.follow("t1"));

    expect(lists.listOf("t1", new Set(["github.com/noldova-com/app"])).items).toHaveLength(1);
  });

  it("finds an issue of the host, and none that isn't there", async () => {
    context.answerModule(aloneMethod, t => HostReference.fromJson(t).number === 3 ? PullRequestSamples.issue("app", 3).toJson() : null);

    expect((await lists.findAsync(new IssueAddress("github.com", "noldova-com/app", 3)))?.title).toBe("Issue 3");
    expect(await lists.findAsync(new IssueAddress("github.com", "noldova-com/app", 4))).toBeNull();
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
      issues = [newer(1), named(2)];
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

  it("says whose pushed commits couldn't be read, beside the issues", async () => {
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues, [new UnreadCommits("t1", "github.com", "noldova-com/app", "/work/app"),
      new UnreadCommits("t1", "github.com", "noldova-com/fork", "/work/app"), new UnreadCommits("t1", "github.com", "noldova-com/other", "/work/other")]).toJson());
    const [list, other] = [lists.follow("t1"), lists.follow("t2")];
    const unread = (folder: string): string => `Couldn't read the commits pushed from ${folder}, so some issues may be missing.`;
    await readAsync(list);

    expect([shown(list), list().failures, other().failures])
      .toEqual([[1, 2], [unread("/work/app"), unread("/work/other")], []]);
    expect([["app"], ["app", "fork"], ["other"], ["none"], []].map(t => lists.listOf("t1", new Set(t.map(name =>
      Resources.formatPullRequestRepositoryKey("github.com", `noldova-com/${name}`)))).failures.length)).toEqual([1, 1, 1, 0, 0]);
  });

  it("says when the sign-in couldn't be checked and checks it again when asked", async () => {
    context.answerModule(signInMethod, () => {
      throw PullRequestSamples.failure("offline");
    });
    lists.stop();
    lists = new TeammateOpenIssues(context, timer);
    const list = lists.follow("t1");
    await Wait.until(() => expect([list().failures, list().isPending]).toEqual([["offline"], false]));

    context.answerModule(signInMethod, () => signIn.toJson());
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([list().failures, shown(list)]).toEqual([[], [1, 2]]));
  });

  it("leaves out an issue on a host GitHub's module can't ask, and lists the others", async () => {
    issues = [named(1), named(5, "t2", "org/My Project/_git/app", "dev.example.com")];
    const [list, other] = [lists.follow("t1"), lists.follow("t2")];
    await readAsync(list);

    expect([shown(list), other().isPending, other().items, other().failures]).toEqual([[1], false, [], []]);
  });

  it("reads a closed issue again after a push alone, and tells the engine only what the host answered for that push", async () => {
    close(1);
    const list = lists.follow("t1");
    await Wait.until(() => expect(settled()).toEqual(["noldova-com/app 1"]));
    context.answerModule(togetherMethod, () => {
      throw PullRequestSamples.failure("offline");
    });
    issues = [newer(1), named(2)];
    changed(EventName.BranchPushed);
    await Wait.until(() => expect(list().failures).toEqual(["Couldn't read the issues of noldova-com/app: offline"]));
    expect(settled()).toEqual(["noldova-com/app 1"]);

    items.set(1, PullRequestSamples.issue("app", 1));
    context.answerModule(togetherMethod, together);
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([shown(list), settled()]).toEqual([[1, 2], ["noldova-com/app 1"]]));
  });

  it("reads an issue once more that is named while the host is asked, and settles only the last answer", async () => {
    const answer = new DeferredResponse();
    context.answerModule(togetherMethod, () => answer.promise);
    const list = lists.follow("t1");
    await Wait.until(() => expect(askedTogether()).toHaveLength(1));
    issues = [newer(1), named(2)];
    changed();
    await Wait.until(() => expect(context.count(MethodName.TeammateIssueList)).toBe(2));
    await Wait.until(() => expect(lists.listOf("t1").isPending).toBe(true));
    context.answerModule(togetherMethod, together);
    answer.resolve(new HostItemList([PullRequestSamples.issue("app", 1, ReferenceState.ClosedDone), PullRequestSamples.issue("app", 2)]).toJson());

    await Wait.until(() => expect(shown(list)).toEqual([1, 2]));
    expect([askedTogether(), settled()]).toEqual([[[1, 2], [1]], []]);
  });

  it("sends no second request once the first one meets the host's limit", async () => {
    nameMany();
    const until = timer.time + 600_000;
    context.answerModule(togetherMethod, () => {
      throw limited(until);
    });
    const list = lists.follow("t1");
    await readAsync(list);
    expect([askedTogether().length, askedAlone(), list().failures]).toEqual([1, [],
      ["Couldn't read the issues of noldova-com/app: The rate limit is used up."]]);

    context.answerModule(togetherMethod, together);
    timer.time = until;
    timer.fire();
    await Wait.until(() => expect(shown(list)).toHaveLength(HostReferenceList.maximumReferences + 1));
  });

  it("asks no more once the window is hidden during a request, and goes on with the rest when it is shown", async () => {
    nameMany();
    const answer = new DeferredResponse();
    context.answerModule(togetherMethod, () => answer.promise);
    const list = lists.follow("t1");
    await Wait.until(() => expect(askedTogether()).toHaveLength(1));
    const first = context.requests.filter(t => t.method === togetherMethod).map(t => t.parameters);
    context.answerModule(togetherMethod, together);
    timer.hide();
    items.delete(1);
    for (const parameters of first)
      answer.resolve(together(parameters));
    await Wait.until(() => expect(shown(list)).toHaveLength(HostReferenceList.maximumReferences - 1));
    expect([askedTogether().length, askedAlone()]).toEqual([1, []]);

    timer.show();
    await Wait.until(() => expect(shown(list)).toHaveLength(HostReferenceList.maximumReferences));
    expect([askedTogether().slice(1), askedAlone()]).toEqual([[[1, HostReferenceList.maximumReferences + 1]], [1]]);
  });

  it("asks no more for a teammate nobody follows any longer", async () => {
    nameMany();
    const answer = new DeferredResponse();
    context.answerModule(togetherMethod, () => answer.promise);
    lists.follow("t1");
    const other = lists.follow("t2");
    await Wait.until(() => expect(askedTogether()).toHaveLength(1));
    lists.unfollow("t1");
    close(1);
    answer.resolve(new HostItemList([...items.values()].slice(0, HostReferenceList.maximumReferences)).toJson());

    await Wait.until(() => expect(settled()).toEqual(["noldova-com/app 1"]));
    expect([askedTogether().length, askedAlone(), other().items]).toEqual([1, [], []]);
  });

  it("takes neither an answer nor a failure that comes after another account signed in", async () => {
    const [closed, refused] = [new DeferredResponse(), new DeferredResponse()];
    context.answerModule(togetherMethod, () => closed.promise);
    context.emitModule("git-github.signInChanged", signIn.toJson());
    const list = lists.follow("t1");
    await Wait.until(() => expect(askedTogether()).toHaveLength(1));
    context.answerModule(togetherMethod, () => refused.promise);
    signIn = accountOf("other");
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(context.requestCount(signInMethod)).toBeGreaterThan(2));
    closed.resolve(new HostItemList([1, 2].map(t => PullRequestSamples.issue("app", t, ReferenceState.ClosedDone))).toJson());
    await Wait.until(() => expect(askedTogether()).toHaveLength(2));
    context.answerModule(togetherMethod, together);
    signIn = accountOf("third");
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(context.requestCount(signInMethod)).toBeGreaterThan(3));
    refused.reject(limited(timer.time + 60_000));

    await Wait.until(() => expect(shown(list)).toEqual([1, 2]));
    expect([settled(), list().failures, askedAlone()]).toEqual([[], [], []]);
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
