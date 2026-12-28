/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import type { JsonValue } from "@noldova/context.json";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostPullRequestHead, HostPullRequestHeads, HostReference,
  HostRepositoryOrigin, HostSignIn, MergeMethod, PullRequestAction, PullRequestActions, PullRequestHeadsQuery, ReferenceState,
  ReviewDecision } from "@noldova/git.hosting.protocol";
import { EventName, MethodName, PullRequestsMatch, PushedRepository, TeammateIdParams, TeammatePullRequestList } from "@noldova/teamrun.protocol";

import { TeammateSourceState } from "../../../src/app/enums/teammate-source-state";
import type { ChatPullRequest } from "../../../src/app/models/chat-pull-request";
import type { OpenPullRequestList } from "../../../src/app/models/open-pull-request-list";
import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { PullRequestActings } from "../../../src/app/services/pull-request-actings";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { PushedPullRequests } from "../../../src/app/services/pushed-pull-requests";
import { TeammateOpenPullRequests } from "../../../src/app/services/teammate-open-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("TeammateOpenPullRequests", () => {
  const signInMethod = "git-github.readSignIn";
  const headsMethod = "git-github.readPullRequestHeads";
  const branchMethod = "git-github.readBranchPullRequest";
  const referenceMethod = "git-github.readReference";
  const originMethod = "git-github.readRepositoryOrigin";
  const app = new PushedRepository("github.com", "noldova-com/app");
  const lib = new PushedRepository("github.com", "noldova-com/lib");
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"]));
  let context: FakeWindowPartContext;
  let watch: PullRequestWatch;
  let pushed: PushedPullRequests;
  let timer: ManualPullRequestTimer;
  let lists: TeammateOpenPullRequests;
  let record: TeammatePullRequestList;
  let signIn: HostSignIn;
  let heads: Map<string, HostPullRequestHeads>;
  let answers: Map<string, BranchPullRequest>;

  const names = (list: Signal<OpenPullRequestList>): readonly string[] => list().items.map(t => `${t.item.reference.repository} ${t.item.reference.number}`);
  const askAsync = async (item: ChatPullRequest): Promise<void> => {
    context.answerModule("git-github.readPullRequestActions",
      () => new PullRequestActions("a".repeat(40), "main", null, null, [MergeMethod.Squash], [], true, true, null).toJson());
    const acting = PullRequestActings.of(context).actingOf(item.item.reference);
    acting.follow(item, false, null);
    await acting.readAsync();
    acting.ask(PullRequestAction.Close);
  };
  const changed = (): void => context.emit(EventName.TeammatePullRequestsChanged, null);

  beforeEach(() => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "one"), PullRequestSamples.recorded("app", 2, "two"),
      PullRequestSamples.recorded("app", 3, "three"), PullRequestSamples.recorded("lib", 4, "four"), PullRequestSamples.recorded("app", 5, "five"),
      PullRequestSamples.recorded("app", 6, "six")], [app, lib], []);
    signIn = signedIn;
    heads = new Map([["noldova-com/app", PullRequestSamples.heads("app", [1, 2, 3, 5])], ["noldova-com/lib", PullRequestSamples.heads("lib", [4])]]);
    answers = new Map([["one", PullRequestSamples.answer(PullRequestSamples.item("app", 1, ReferenceState.Draft))],
      ["two", PullRequestSamples.answer(PullRequestSamples.item("app", 2, ReferenceState.Open), [CheckState.Succeeded])],
      ["three", PullRequestSamples.answer(PullRequestSamples.item("app", 3, ReferenceState.Open), [CheckState.Succeeded])],
      ["four", PullRequestSamples.answer(PullRequestSamples.item("lib", 4, ReferenceState.Open), [CheckState.Running])],
      ["five", PullRequestSamples.answer(PullRequestSamples.item("app", 5, ReferenceState.Open), [CheckState.Failed, CheckState.Running, CheckState.Failed])]]);
    context = PullRequestBatches.serve(new FakeWindowPartContext())
      .answer(MethodName.TeammatePullRequestList, () => record.toJson())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answerModule(signInMethod, () => signIn.toJson())
      .answerModule(headsMethod, t => (heads.get(PullRequestHeadsQuery.fromJson(t).path) ?? new HostPullRequestHeads([], false)).toJson())
      .answerModule(originMethod, PullRequestSamples.noFork)
      .answerModule(referenceMethod, () => null)
      .answerModule(branchMethod, t => (answers.get(BranchQuery.fromJson(t).branch) ?? new BranchPullRequest(null, [])).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    timer = new ManualPullRequestTimer();
    watch = new PullRequestWatch(context, timer);
    pushed = new PushedPullRequests(context, timer);
    lists = new TeammateOpenPullRequests(context, pushed, watch);
  });

  afterEach(() => {
    PullRequestActings.release(context);
    lists.stop();
    pushed.stop();
    watch.stop();
  });

  it("lists a teammate's open pull requests, failing ones first, then running ones, and drafts last, and asks the host only about open ones", async () => {
    heads.set("noldova-com/app", PullRequestSamples.heads("app", [1, 2, 3, 5, 6]));
    const list = lists.follow("t1");

    expect(list().state).toBe(TeammateSourceState.Reading);
    await Wait.until(() => expect(names(list)).toEqual(["app 5", "lib 4", "app 3", "app 2", "app 1"]));
    expect([list().state, list().failures]).toEqual([TeammateSourceState.Shown, []]);
    expect(list().items[0]?.failedChecks.map(t => t.name)).toEqual(["Check 1", "Check 3"]);
    expect(context.allParametersOf(MethodName.TeammatePullRequestList).map(t => TeammateIdParams.fromJson(t).teammateId)).toEqual(["t1"]);
    expect(context.requestCount(headsMethod)).toBe(2);
    expect(context.requests.filter(t => t.method === branchMethod).map(t => BranchQuery.fromJson(t.parameters).branch).sort())
      .toEqual(["five", "four", "one", "six", "three", "two"]);
  });

  it("says when the repository a teammate's fork was made from can't be read, though the fork has no pull request", async () => {
    record = new TeammatePullRequestList([], [lib], []);
    context.answerModule(originMethod, () => new HostRepositoryOrigin("noldova-com/lib", "upstream/lib").toJson());
    context.answerModule(headsMethod, t => {
      if (PullRequestHeadsQuery.fromJson(t).path === "upstream/lib")
        throw PullRequestSamples.failure("offline");
      return PullRequestSamples.heads("lib", []).toJson();
    });
    const list = lists.follow("t1");

    await Wait.until(() => expect(list().failures)
      .toEqual(["Couldn't read the open pull requests of upstream/lib for the pushed branches: offline"]));
  });

  it("says when the text of a pull request couldn't be read, beside the list, and reads it again when asked", async () => {
    const url = "https://github.com/noldova-com/lib/pull/4";
    record = new TeammatePullRequestList([PullRequestSamples.recorded("lib", 4, "four")], [lib], []);
    heads.set("noldova-com/lib", new HostPullRequestHeads([new HostPullRequestHead(new HostReference("git-github", "noldova-com", "lib", 4), "Change 4", url,
      "four", "main", undefined, "a".repeat(40))], false));
    context.answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], [], [url]).toJson())
      .answerModule("git-github.readPullRequest", () => {
        throw PullRequestSamples.failure("offline");
      });
    const list = lists.follow("t1");
    await Wait.until(() => expect([names(list), list().failures])
      .toEqual([["lib 4"], ["Couldn't read which issues the pull requests of noldova-com/lib name: offline"]]));

    context.answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson());
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([names(list), list().failures]).toEqual([["lib 4"], []]));
  });

  it("finds a teammate's pull request from a fork by the branch and number its chat follows", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "dev/app:one"),
      PullRequestSamples.recorded("app", 2, "dev/app:one")], [app], []);
    context.answerModule(referenceMethod, t => PullRequestSamples.item("app", HostReference.fromJson(t).number, ReferenceState.Open).toJson());
    const list = lists.follow("t1");
    await Wait.until(() => expect([...names(list)].sort()).toEqual(["app 1", "app 2"]));

    const { key } = PullRequestBranch.recorded("github.com", "noldova-com/app", "dev/app:one", 2);
    expect(lists.listOn("t1", new Set([key])).items.map(t => t.item.reference.number)).toEqual([2]);
    const checkedOut = new PullRequestBranch("github.com", "noldova-com/app", "dev/app:one");
    expect(lists.listOn("t1", new Set([checkedOut.key])).items).toHaveLength(2);
  });

  it("knows nothing of a teammate it doesn't follow", () => {
    expect([lists.isRecordRead("t9"), lists.hasRecorded("t9", "https://github.com/noldova-com/app/pull/1"), lists.failureOf("t9")]).toEqual([false, null, null]);
    expect(lists.listOn("t9", new Set()).isPending).toBe(true);
  });

  it("reads a teammate's open pull requests again for someone who looks, and nothing for a teammate it doesn't follow", async () => {
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list)).toEqual(["app 5", "lib 4", "app 3", "app 2", "app 1"]));
    timer.time += 61_000;
    answers.set("two", PullRequestSamples.answer(PullRequestSamples.item("app", 2, ReferenceState.Open), [CheckState.Failed]));

    lists.readRecent("t2");
    expect(context.requestCount(branchMethod)).toBe(5);
    lists.readRecent("t1");
    await Wait.until(() => expect(list().items.filter(t => t.isFailing).map(t => t.item.reference.number)).toEqual([5, 2]));
    expect(context.requestCount(branchMethod)).toBe(10);
  });

  it("says nothing while it knows none yet, and shows those it knows while it still reads the rest", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two"), PullRequestSamples.recorded("lib", 4, "four")], [app, lib], []);
    const [appHeads, libHeads, two] = [new DeferredResponse(), new DeferredResponse(), new DeferredResponse()];
    context.answerModule(headsMethod, t => (PullRequestHeadsQuery.fromJson(t).path === app.path ? appHeads : libHeads).promise);
    context.answerModule(branchMethod, t => BranchQuery.fromJson(t).branch === "two" ? two.promise : (answers.get("four") as BranchPullRequest).toJson());
    const list = lists.follow("t1");

    await Wait.until(() => expect(context.requestCount(headsMethod)).toBe(2));
    expect(list().state).toBe(TeammateSourceState.Reading);
    appHeads.resolve(PullRequestSamples.heads("app", [2]).toJson());
    await Wait.until(() => expect(context.requestCount(branchMethod)).toBe(1));
    expect(list().state).toBe(TeammateSourceState.Reading);
    two.resolve((answers.get("two") as BranchPullRequest).toJson());
    await Wait.until(() => expect([list().state, names(list)]).toEqual([TeammateSourceState.Shown, ["app 2"]]));
    libHeads.resolve(PullRequestSamples.heads("lib", [4]).toJson());
    await Wait.until(() => expect(names(list)).toEqual(["lib 4", "app 2"]));
  });

  it("shows a pull request once it is recorded and open, and drops it once it is merged", async () => {
    record = new TeammatePullRequestList([], [], []);
    const list = lists.follow("t1");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.Shown));
    expect(list().items).toEqual([]);

    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two")], [app], []);
    changed();
    await Wait.until(() => expect(names(list)).toEqual(["app 2"]));

    answers.set("two", PullRequestSamples.answer(PullRequestSamples.item("app", 2, ReferenceState.Merged)));
    watch.readAll();
    await Wait.until(() => expect(names(list)).toEqual([]));
    EngineResync.request(context);
    await Wait.until(() => expect(context.count(MethodName.TeammatePullRequestList)).toBe(3));
  });

  it("says which module isn't installed, that GitHub is signed out and why the sign-in can't be read, but not for a teammate with nothing", async () => {
    context.changeDependency("git-github", false);
    const list = lists.follow("t1");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.ModuleMissing));
    expect(list().failures).toEqual(["The GitHub module isn't installed, so pull requests don't show."]);

    signIn = HostSignIn.signedOut();
    context.changeDependency("git-github", true);
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.SignedOut, ["Sign in to GitHub to see pull requests"]]));

    context.answerModule(signInMethod, () => {
      throw PullRequestSamples.failure("The keychain is locked.");
    });
    context.emitModule("git-github.signInChanged", signedIn.toJson());
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.Failed, ["The keychain is locked."]]));

    const asked = new DeferredResponse();
    context.answerModule(signInMethod, () => asked.promise);
    const late = new TeammateOpenPullRequests(context, pushed, watch);
    const reading = late.follow("t1");
    await Wait.until(() => expect(context.count(MethodName.TeammatePullRequestList)).toBe(2));
    expect([reading().state, reading().failures]).toEqual([TeammateSourceState.Reading, []]);
    late.stop();
    asked.resolve(signedIn.toJson());

    record = new TeammatePullRequestList([], [], []);
    changed();
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.Shown, []]));
  });

  it("says which repository, branch and push log couldn't be read, beside what it could", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two"), PullRequestSamples.recorded("app", 3, "three"),
      PullRequestSamples.recorded("app", 9, "nine")], [app, lib], ["/work/broken"]);
    heads.set("noldova-com/app", PullRequestSamples.heads("app", Array.from({ length: 100 }, (_, index) => index < 8 ? index + 1 : index + 2), true));
    context.answerModule(headsMethod, t => {
      const { path, page } = PullRequestHeadsQuery.fromJson(t);
      if (path === "noldova-com/lib")
        throw PullRequestSamples.failure("offline");
      const later = PullRequestSamples.heads("app", Array.from({ length: 100 }, (_, index) => page * 1000 + index), true);
      return (page === 1 ? heads.get(path) as HostPullRequestHeads : later).toJson();
    });
    context.answerModule(branchMethod, t => {
      if (BranchQuery.fromJson(t).branch === "three")
        throw PullRequestSamples.failure("busy");
      return (answers.get("two") as BranchPullRequest).toJson();
    });
    const list = lists.follow("t1");

    await Wait.until(() => expect(list().failures).toEqual(["Couldn't read what was pushed from /work/broken, so some pull requests may be missing.",
      "Couldn't read the open pull requests of noldova-com/lib for the pushed branches: offline",
      "Couldn't read the pull request of noldova-com/app three: GitHub gave no usable answer."]));
    await Wait.until(() => expect(names(list)).toEqual(["app 2"]));
  });

  it("reads a recorded pull request by itself when the repository has more open ones than it lists, and doesn't claim one it can't confirm", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 3, "three"), PullRequestSamples.recorded("app", 8, "eight"),
      PullRequestSamples.recorded("app", 9, "nine")], [app], []);
    context.answerModule(headsMethod, t => PullRequestSamples.heads("app",
        Array.from({ length: 100 }, (_, index) => PullRequestHeadsQuery.fromJson(t).page * 1_000 + index), true).toJson())
      .answerModule(referenceMethod, t => HostReference.fromJson(t).number === 9 ? PullRequestSamples.item("app", 9, ReferenceState.Merged).toJson() : null);
    const list = lists.follow("t1");

    await Wait.until(() => expect([names(list), list().isPending]).toEqual([["app 3"], false]));
    expect([list().numbered, list().failures]).toEqual([[], []]);
  });

  it("lists an open pull request with a question once, and apart from the open ones once its repository no longer lists it", async () => {
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list)).toEqual(["app 5", "lib 4", "app 3", "app 2", "app 1"]));
    const item = list().items.find(t => t.item.reference.number === 2);
    await askAsync(item ?? PullRequestSamples.chatPullRequest(9, ReferenceState.Open));
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(context.requestCount(headsMethod)).toBe(3));
    await Wait.until(() => expect([names(list), list().asked]).toEqual([["app 5", "lib 4", "app 3", "app 2", "app 1"], []]));

    heads.set("noldova-com/app", PullRequestSamples.heads("app", [1, 3, 5]));
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect([names(list), list().asked.map(t => t.item.reference.number)]).toEqual([["app 5", "lib 4", "app 3", "app 1"], [2]]));
  });

  it("shows a pull request with a question as it was last seen until it is read in this list too", async () => {
    const answer = new DeferredResponse();
    context.answerModule(branchMethod, t => {
      const { branch } = BranchQuery.fromJson(t);
      return branch === "six" ? answer.promise : (answers.get(branch) ?? new BranchPullRequest(null, [])).toJson();
    });
    await askAsync(PullRequestSamples.chatPullRequest(6, ReferenceState.Open));
    const list = lists.follow("t1");
    const asked = (): readonly (readonly [string, ReferenceState])[] => list().asked.map(t => [t.item.title, t.item.state]);

    await Wait.until(() => expect(asked()).toEqual([["Change 6", ReferenceState.Open]]));
    answer.resolve(PullRequestSamples.answer(PullRequestSamples.item("app", 6, ReferenceState.Closed)).toJson());
    await Wait.until(() => expect(asked()).toEqual([["Change 6", ReferenceState.Closed]]));
  });

  it("shows two open pull requests of one branch, and the older one alone, until it is merged", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "two"), PullRequestSamples.recorded("app", 2, "two")], [app], []);
    const asked: number[] = [];
    let state: ReferenceState = ReferenceState.Open;
    context.answerModule(referenceMethod, t => {
      const { number } = HostReference.fromJson(t);
      asked.push(number);
      return PullRequestSamples.item("app", number, state).toJson();
    });
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list)).toEqual(["app 2", "app 1"]));
    expect(list().items.map(t => [t.item.title, t.checksState, t.reviewDecision])).toEqual([["Change 2", CheckState.Succeeded, ReviewDecision.Waiting],
      ["Change 1", null, ReviewDecision.Waiting]]);
    expect([list().failures, asked]).toEqual([[], [1]]);

    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "two")], [app], []);
    changed();
    await Wait.until(() => expect(names(list)).toEqual(["app 1"]));
    state = ReferenceState.Merged;
    watch.readAll();
    await Wait.until(() => expect(names(list)).toEqual([]));
  });

  it("keeps a pull request the repository lists as open, with its number alone when no read gives its title, or with its last title", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "two"), PullRequestSamples.recorded("app", 2, "two")], [app], []);
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list)).toEqual(["app 2"]));
    expect([list().numbered.map(t => [t.label, t.url]), list().total, list().failures])
      .toEqual([[["app #1", "https://github.com/noldova-com/app/pull/1"]], 2, []]);

    context.answerModule(referenceMethod, () => PullRequestSamples.item("app", 1, ReferenceState.Open).toJson());
    watch.readAll();
    await Wait.until(() => expect([names(list), list().numbered]).toEqual([["app 2", "app 1"], []]));
    context.answerModule(referenceMethod, () => null);
    watch.readAll();
    await Wait.until(() => expect(context.requestCount(referenceMethod)).toBe(3));
    await Wait.until(() => expect([names(list), list().numbered]).toEqual([["app 2", "app 1"], []]));
  });

  it("says it still reads a number recorded since on a branch it already read, listed or not, until each is shown or failed", async () => {
    heads.set("noldova-com/app", PullRequestSamples.heads("app", [1, 2, ...Array.from({ length: 98 }, (_, t) => t + 1001)], true));
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two")], [app], []);
    const list = lists.follow("t1");
    await Wait.until(() => expect([names(list), list().isPending]).toEqual([["app 2"], false]));
    const answersByNumber = new Map([[1, new DeferredResponse()], [9, new DeferredResponse()]]);
    context.answerModule(referenceMethod, t => (answersByNumber.get(HostReference.fromJson(t).number) as DeferredResponse).promise);

    record = new TeammatePullRequestList([1, 2, 9].map(t => PullRequestSamples.recorded("app", t, "two")), [app], []);
    changed();
    await Wait.until(() => expect(context.requestCount(referenceMethod)).toBe(2));
    expect([names(list), list().numbered, list().failures, list().isPending]).toEqual([["app 2"], [], [], true]);
    answersByNumber.get(1)?.resolve(PullRequestSamples.item("app", 1, ReferenceState.Open).toJson());
    answersByNumber.get(9)?.reject(PullRequestSamples.failure("offline"));
    await Wait.until(() => expect(list().isPending).toBe(false));
    expect([names(list), list().numbered, list().failures])
      .toEqual([["app 2", "app 1"], [], ["Couldn't read noldova-com/app #9: GitHub gave no usable answer."]]);
  });

  it("shows no pull request of a repository only a second account could see once that account signs out, and says it needs a sign-in", async () => {
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("dev", "bob"));
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list).includes("lib 4")).toBe(true));

    heads.set("noldova-com/lib", HostPullRequestHeads.signedOut());
    context.emitModule("git-github.accountsChanged", PullRequestSamples.accounts("dev"));
    expect(names(list)).toEqual([]);
    await Wait.until(() => expect([names(list).length, list().isPending]).toEqual([4, false]));
    expect([list().state, names(list).includes("lib 4"), list().failures])
      .toEqual([TeammateSourceState.Shown, false, ["Sign in to GitHub to see the pull requests of noldova-com/lib"]]);
  });

  it("names a failed read by number only for the teammate whose pull request it is, when two teammates share a branch", async () => {
    const own = new Map([["t1", new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "two")], [app], [])],
      ["t2", new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two")], [app], [])]]);
    context.answer(MethodName.TeammatePullRequestList, t => (own.get(TeammateIdParams.fromJson(t).teammateId) as TeammatePullRequestList).toJson())
      .answerModule(referenceMethod, () => {
        throw PullRequestSamples.failure("offline");
      });
    const first = lists.follow("t1");
    const second = lists.follow("t2");

    await Wait.until(() => expect(first().failures).toEqual(["Couldn't read noldova-com/app #1: offline"]));
    await Wait.until(() => expect([names(second), second().failures]).toEqual([["app 2"], []]));
    expect([first().numbered.map(t => t.label), names(first)]).toEqual([["app #1"], []]);
  });

  it("reads only a failed repository or number again when asked", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "two"), PullRequestSamples.recorded("lib", 4, "four")], [app, lib], []);
    context.answerModule(headsMethod, t => {
      const { path } = PullRequestHeadsQuery.fromJson(t);
      if (path === "noldova-com/lib")
        throw PullRequestSamples.failure("offline");
      return PullRequestSamples.heads("app", [1, 2]).toJson();
    }).answerModule(referenceMethod, () => {
      throw PullRequestSamples.failure("busy");
    });
    const list = lists.follow("t1");
    const unread = ["Couldn't read the open pull requests of noldova-com/lib for the pushed branches: offline", "Couldn't read noldova-com/app #1: busy"];
    await Wait.until(() => expect(list().failures).toEqual(unread));

    context.answerModule(referenceMethod, () => PullRequestSamples.item("app", 1, ReferenceState.Open).toJson());
    list().unread[1]?.retry?.();
    await Wait.until(() => expect([names(list), list().failures]).toEqual([["app 1"], unread.slice(0, 1)]));
    context.answerModule(headsMethod, t => PullRequestSamples.heads(PullRequestHeadsQuery.fromJson(t).path.replace("noldova-com/", ""), [1, 4]).toJson());
    list().unread[0]?.retry?.();
    await Wait.until(() => expect([names(list), list().failures]).toEqual([["lib 4", "app 1"], []]));
  });

  it("says a repository the account isn't signed in for needs a sign-in", async () => {
    heads.set("noldova-com/lib", HostPullRequestHeads.signedOut());
    const list = lists.follow("t1");

    await Wait.until(() => expect(list().failures).toEqual(["Sign in to GitHub to see the pull requests of noldova-com/lib"]));
    heads.set("noldova-com/lib", PullRequestSamples.heads("lib", [4]));
    context.emit(EventName.BranchPushed, lib.toJson());
    await Wait.until(() => expect([list().failures, names(list).includes("lib 4")]).toEqual([[], true]));
  });

  it("says when GitHub doesn't show a repository, in place of the pull requests it listed there", async () => {
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list).includes("lib 4")).toBe(true));
    heads.set("noldova-com/lib", HostPullRequestHeads.unseen());
    context.emit(EventName.BranchPushed, lib.toJson());

    await Wait.until(() => expect([names(list).includes("lib 4"), list().failures])
      .toEqual([false, ["GitHub doesn't show noldova-com/lib to the sign-in it's read with"]]));
  });

  it("says why the record couldn't be read, keeps what it had, and reads it again after a change", async () => {
    const failing = (): JsonValue => {
      throw PullRequestSamples.failure("closed");
    };
    const unread = "Couldn't read this teammate's pull requests: closed";
    context.answer(MethodName.TeammatePullRequestList, failing);
    const list = lists.follow("t1");
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.Failed, [unread]]));
    expect(context.lines).toContain(unread);

    context.answer(MethodName.TeammatePullRequestList, () => record.toJson());
    changed();
    await Wait.until(() => expect([list().items.length, list().failures]).toEqual([5, []]));
    context.answer(MethodName.TeammatePullRequestList, failing);
    changed();
    await Wait.until(() => expect([list().items.length, list().failures]).toEqual([5, [unread]]));
  });

  it("says a failed read after a teammate had nothing, and nothing again once it is read", async () => {
    record = new TeammatePullRequestList([], [], []);
    const list = lists.follow("t1");
    await Wait.until(() => expect(list().state).toBe(TeammateSourceState.Shown));

    context.answer(MethodName.TeammatePullRequestList, () => {
      throw PullRequestSamples.failure("closed");
    });
    changed();
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.Failed,
      ["Couldn't read this teammate's pull requests: closed"]]));
    context.answer(MethodName.TeammatePullRequestList, () => record.toJson());
    changed();
    await Wait.until(() => expect([list().state, list().failures]).toEqual([TeammateSourceState.Shown, []]));
  });

  it("reads a known repository again for a pull request recorded since, after a read already going, and not for an older one", async () => {
    record = new TeammatePullRequestList([PullRequestSamples.recorded("app", 2, "two")], [app], []);
    const list = lists.follow("t1");
    await Wait.until(() => expect(names(list)).toEqual(["app 2"]));
    expect(context.requestCount(headsMethod)).toBe(1);

    record = new TeammatePullRequestList([...record.pullRequests, PullRequestSamples.recorded("app", 9, "merged")], [app], []);
    changed();
    await Wait.until(() => expect(context.count(MethodName.TeammatePullRequestList)).toBe(2));
    await Wait.until(() => expect(names(list)).toEqual(["app 2"]));
    expect(context.requestCount(headsMethod)).toBe(1);

    answers.set("seven", PullRequestSamples.answer(PullRequestSamples.item("app", 7, ReferenceState.Open)));
    heads.set("noldova-com/app", PullRequestSamples.heads("app", [2, 7]));
    timer.time += 1_000;
    const opened = new Date(timer.time).toISOString();
    record = new TeammatePullRequestList([...record.pullRequests, PullRequestSamples.recorded("app", 7, "seven", opened)], [app], []);
    changed();
    await Wait.until(() => expect(names(list)).toEqual(["app 7", "app 2"]));
    expect(context.requestCount(headsMethod)).toBe(2);

    const late = new DeferredResponse();
    const older = PullRequestSamples.heads("app", [2, 7]).toJson();
    context.answerModule(headsMethod, () => late.promise);
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect(context.requestCount(headsMethod)).toBe(3));
    context.answerModule(headsMethod, () => PullRequestSamples.heads("app", [2, 7, 8]).toJson());
    answers.set("eight", PullRequestSamples.answer(PullRequestSamples.item("app", 8, ReferenceState.Open)));
    timer.time += 1_000;
    record = new TeammatePullRequestList([...record.pullRequests, PullRequestSamples.recorded("app", 8, "eight", new Date(timer.time).toISOString())],
      [app], []);
    changed();
    await Wait.until(() => expect(context.count(MethodName.TeammatePullRequestList)).toBe(4));
    late.resolve(older);
    await Wait.until(() => expect(names(list)).toEqual(["app 8", "app 7", "app 2"]));
    expect(context.requestCount(headsMethod)).toBe(4);
  });

  it("keeps the newest record when an older read ends later, and stops reading once nobody follows the teammate", async () => {
    const asked = new DeferredResponse();
    context.answer(MethodName.TeammatePullRequestList, () => asked.promise);
    const list = lists.follow("t1");
    lists.follow("t1");
    const reads = pushed.readsOf(app);
    await Wait.until(() => expect(reads.open?.size).toBe(4));
    expect(list().state).toBe(TeammateSourceState.Reading);
    context.answer(MethodName.TeammatePullRequestList, () => record.toJson());
    changed();
    await Wait.until(() => expect(names(list)).toHaveLength(5));
    asked.resolve(new TeammatePullRequestList([], [], []).toJson());
    await asked.promise;
    expect(names(list)).toHaveLength(5);

    lists.unfollow("t1");
    const asks = context.requestCount(branchMethod);
    lists.unfollow("t1");
    lists.unfollow("t1");
    watch.readAll();
    changed();
    expect([context.requestCount(branchMethod), context.count(MethodName.TeammatePullRequestList)]).toEqual([asks, 2]);
  });

  it("lets a fault of its own through", async () => {
    const rejections = UnhandledRejections.catch();
    try {
      context.answer(MethodName.TeammatePullRequestList, PullRequestSamples.fault);
      lists.follow("t1");

      await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      rejections.stop();
    }
  });

  it("gives a window one list, and a new one after it is let go", () => {
    const first = TeammateOpenPullRequests.of(context);

    expect(TeammateOpenPullRequests.of(context)).toBe(first);
    TeammateOpenPullRequests.release(context);
    TeammateOpenPullRequests.release(context);
    expect(TeammateOpenPullRequests.of(context)).not.toBe(first);
    TeammateOpenPullRequests.release(context);
    PushedPullRequests.release(context);
    PushedPullRequests.release(context);
    PullRequestWatch.release(context);
  });
});
