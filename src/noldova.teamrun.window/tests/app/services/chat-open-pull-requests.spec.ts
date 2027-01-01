/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BranchPullRequest, BranchQuery, HostAccount, HostSignIn, ReferenceState } from "@noldova/git.hosting.protocol";
import { type CreatedPullRequest, CreatedPullRequestList, EventName, MethodName, PullRequestsMatch, PushedRepository,
  PushedRepositoryList } from "@noldova/teamrun.protocol";

import { Resources } from "../../../src/resources";
import { ChatOpenPullRequests } from "../../../src/app/services/chat-open-pull-requests";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { PushedPullRequests } from "../../../src/app/services/pushed-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatOpenPullRequests", () => {
  let context: FakeWindowPartContext;
  let pushed: PushedPullRequests;
  let watch: PullRequestWatch;
  let lists: ChatOpenPullRequests;
  let created: CreatedPullRequest[];

  const shown = (leftOut: readonly number[] = []): string[] => [...lists.listsWithout(t => leftOut.some(u => t.endsWith(`/${u}`)))]
    .map(([chatId, list]) => `${chatId}: ${list.items.map(t => t.item.reference.number).join(", ")}`);

  beforeEach(() => {
    created = [PullRequestSamples.created("c1", "app", 1, "b1"), PullRequestSamples.created("c1", "app", 2, "b2"),
      PullRequestSamples.created("c2", "app", 3, "b3")];
    context = PullRequestBatches.serve(new FakeWindowPartContext())
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created).toJson())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson())
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork)
      .answerModule("git-github.readPullRequestHeads", () => PullRequestSamples.heads("app", [1, 2, 3]).toJson())
      .answerModule("git-github.readBranchPullRequest", t => {
        const number = Number(BranchQuery.fromJson(t).branch.slice(1));
        return new BranchPullRequest(PullRequestSamples.item("app", number, ReferenceState.Open), []).toJson();
      });
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    const timer = new ManualPullRequestTimer();
    watch = new PullRequestWatch(context, timer);
    pushed = new PushedPullRequests(context, timer);
    lists = new ChatOpenPullRequests(context, pushed, watch);
  });

  afterEach(() => {
    lists.stop();
    pushed.stop();
    watch.stop();
  });

  it("lists each chat's open pull requests while someone follows, without those left out, and reads again after a change", async () => {
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c1", "app", 2, "b2").toJson());
    expect(context.count(MethodName.CreatedPullRequestList)).toBe(0);
    lists.follow(Resources.everyChatKey);
    lists.follow(Resources.everyChatKey);
    await Wait.until(() => expect(shown()).toEqual(["c1: 2, 1", "c2: 3"]));
    expect([lists.isRead(), lists.failure(), shown([2, 3])]).toEqual([true, null, ["c1: 1"]]);
    expect(context.count(MethodName.CreatedPullRequestList)).toBe(1);

    created = created.slice(0, 1);
    EngineResync.request(context);
    await Wait.until(() => expect(shown()).toEqual(["c1: 1"]));
    lists.unfollow(Resources.everyChatKey);
    expect(shown()).toEqual(["c1: 1"]);
    lists.unfollow(Resources.everyChatKey);
    expect([lists.isRead(), shown()]).toEqual([false, []]);
  });

  it("lists one chat's own pull requests, without reading another chat's, and takes in every chat while someone follows them all", async () => {
    const branches = (): string[] => context.requests.filter(t => t.method === "git-github.readBranchPullRequest")
      .map(t => BranchQuery.fromJson(t.parameters).branch).sort();
    const own = (chatId: string): number[] => lists.listOf(chatId).items.map(t => t.item.reference.number);
    lists.follow("c2");
    lists.follow("c2");
    expect(lists.listOf("c2").isPending).toBe(true);
    await Wait.until(() => expect([own("c2"), branches()]).toEqual([[3], ["b3"]]));
    expect([lists.listOf("c1").total, lists.listOf("c1").isPending]).toEqual([0, false]);

    lists.follow(Resources.everyChatKey);
    await Wait.until(() => expect([own("c1"), branches()]).toEqual([[2, 1], ["b1", "b2", "b3"]]));
    lists.unfollow(Resources.everyChatKey);
    lists.unfollow(Resources.everyChatKey);
    lists.unfollow("c2");
    expect([shown(), context.count(MethodName.CreatedPullRequestList)]).toEqual([["c2: 3"], 1]);
  });

  it("follows a second chat while the list is still read", async () => {
    const asked = new DeferredResponse();
    context.answer(MethodName.CreatedPullRequestList, () => asked.promise);
    lists.follow("c1");
    lists.follow("c2");
    asked.resolve(new CreatedPullRequestList(created).toJson());

    await Wait.until(() => expect(shown()).toEqual(["c1: 2, 1", "c2: 3"]));
    expect(context.count(MethodName.CreatedPullRequestList)).toBe(1);
  });

  it("keeps a repository only a chat's own pull request names while someone follows, and reads it no sooner when the state changes", async () => {
    const lib = new PushedRepository("github.com", "noldova-com/lib");
    created.push(PullRequestSamples.created("c2", "lib", 3, "b3"));
    context.answer(MethodName.PushedRepositoryList, () => new PushedRepositoryList([]).toJson());
    lists.follow(Resources.everyChatKey);
    await Wait.until(() => expect(shown()).toEqual(["c1: 2, 1", "c2: 3, 3"]));
    const reads = context.requests.filter(t => t.method.startsWith("git-github.")).length;

    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(context.count(MethodName.PushedRepositoryList)).toBe(1));
    expect([shown(), pushed.readsOf(lib).open?.size]).toEqual([["c1: 2, 1", "c2: 3, 3"], 3]);
    expect(context.requests.filter(t => t.method.startsWith("git-github.")).length).toBe(reads);

    lists.unfollow(Resources.everyChatKey);
    const known = pushed.readsOf(lib);
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(known.isForgotten).toBe(true));
  });

  it("is pending until the last of a chat's pull requests is read, and settled once that read fails", async () => {
    const last = new DeferredResponse();
    const all = created;
    created = all.slice(0, 1);
    context.answerModule("git-github.readBranchPullRequest", t => BranchQuery.fromJson(t).branch === "b2" ? last.promise
      : new BranchPullRequest(PullRequestSamples.item("app", 1, ReferenceState.Open), []).toJson());
    lists.follow("c1");
    await Wait.until(() => expect([lists.listOf("c1").total, lists.listOf("c1").isPending, lists.isRead()]).toEqual([1, false, true]));
    created = all;
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c1", "app", 2, "b2").toJson());
    await Wait.until(() => expect([lists.listOf("c1").total, lists.listOf("c1").isPending, lists.isRead()]).toEqual([1, true, true]));

    last.reject(PullRequestSamples.failure("offline"));
    await Wait.until(() => expect([lists.listOf("c1").total, lists.listOf("c1").isPending]).toEqual([2, false]));
    expect(lists.listOf("c1").failures).toEqual(["Couldn't read the pull request of noldova-com/app b2: offline"]);
  });

  it("keeps the newest list when an older read ends later, and says why it couldn't be read", async () => {
    const late = new DeferredResponse();
    context.answer(MethodName.CreatedPullRequestList, () => late.promise);
    lists.follow(Resources.everyChatKey);
    context.answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created.slice(2)).toJson());
    context.emit(EventName.PullRequestReleased, null);
    await Wait.until(() => expect(shown()).toEqual(["c2: 3"]));
    late.resolve(new CreatedPullRequestList(created).toJson());
    await late.promise;
    expect(shown()).toEqual(["c2: 3"]);

    context.answer(MethodName.CreatedPullRequestList, () => {
      throw PullRequestSamples.failure("closed");
    });
    context.emit(EventName.ChatRewound, null);
    await Wait.until(() => expect(lists.failure()?.text).toBe("Couldn't read the pull requests teammates opened: closed"));
    expect(shown()).toEqual(["c2: 3"]);
    context.answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created).toJson());
    lists.failure()?.retry?.();
    await Wait.until(() => expect([lists.failure(), shown()]).toEqual([null, ["c1: 2, 1", "c2: 3"]]));
  });

  it("lets a fault of its own through", async () => {
    const rejections = UnhandledRejections.catch();
    try {
      context.answer(MethodName.CreatedPullRequestList, PullRequestSamples.fault);
      lists.follow(Resources.everyChatKey);

      await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      rejections.stop();
    }
  });

  it("gives a window one list, and a new one after it is let go", () => {
    const first = ChatOpenPullRequests.of(context);

    expect(ChatOpenPullRequests.of(context)).toBe(first);
    ChatOpenPullRequests.release(context);
    ChatOpenPullRequests.release(context);
    expect(ChatOpenPullRequests.of(context)).not.toBe(first);
    ChatOpenPullRequests.release(context);
    PushedPullRequests.release(context);
    PullRequestWatch.release(context);
  });
});
