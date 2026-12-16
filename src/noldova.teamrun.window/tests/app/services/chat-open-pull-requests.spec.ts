/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BranchPullRequest, BranchQuery, HostAccount, HostSignIn, ReferenceState } from "@noldova/git.hosting.protocol";
import { type CreatedPullRequest, CreatedPullRequestList, EventName, MethodName, PullRequestsMatch } from "@noldova/teamrun.protocol";

import { ChatOpenPullRequests } from "../../../src/app/services/chat-open-pull-requests";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { PushedPullRequests } from "../../../src/app/services/pushed-pull-requests";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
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
    context = new FakeWindowPartContext()
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created).toJson())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson())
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
    context.emit(EventName.PullRequestCreated, null);
    expect(context.count(MethodName.CreatedPullRequestList)).toBe(0);
    lists.follow();
    lists.follow();
    await Wait.until(() => expect(shown()).toEqual(["c1: 2, 1", "c2: 3"]));
    expect([lists.isRead(), lists.failure(), shown([2, 3])]).toEqual([true, null, ["c1: 1"]]);
    expect(context.count(MethodName.CreatedPullRequestList)).toBe(1);

    created = created.slice(0, 1);
    EngineResync.request(context);
    await Wait.until(() => expect(shown()).toEqual(["c1: 1"]));
    lists.unfollow();
    expect(shown()).toEqual(["c1: 1"]);
    lists.unfollow();
    expect([lists.isRead(), shown()]).toEqual([false, []]);
  });

  it("keeps the newest list when an older read ends later, and says why it couldn't be read", async () => {
    const late = new DeferredResponse();
    context.answer(MethodName.CreatedPullRequestList, () => late.promise);
    lists.follow();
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
      lists.follow();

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
