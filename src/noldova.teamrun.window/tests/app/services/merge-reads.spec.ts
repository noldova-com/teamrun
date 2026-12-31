/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { HostReference, MergeMethod, PullRequestActions, PullRequestBlock, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

import { ChatPullRequest } from "../../../src/app/models/chat-pull-request";
import { MergeReads } from "../../../src/app/services/merge-reads";
import { PullRequestActings } from "../../../src/app/services/pull-request-actings";
import { PullRequestWatch } from "../../../src/app/services/pull-request-watch";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ManualPullRequestTimer } from "../../fixtures/manual-pull-request-timer.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("MergeReads", () => {
  const method = "git-github.readPullRequestActions";
  let context: FakeWindowPartContext;
  let timer: ManualPullRequestTimer;
  let reads: MergeReads;

  const itemOf = (repository: string, number: number): ChatPullRequest =>
    new ChatPullRequest(PullRequestSamples.item(repository, number, ReferenceState.Open), null, ReviewDecision.Approved, []);
  const answer = (block: PullRequestBlock | null): void => {
    context.answerModule(method, () => new PullRequestActions(PullRequestSamples.changes.headCommit, "main", null, block,
      block === null ? [MergeMethod.Squash] : [], [], false, true, null).toJson());
  };
  const asked = (): readonly string[] => context.requests.filter(t => t.method === method).map(t => HostReference.fromJson(t.parameters))
    .map(t => `${t.repository} ${t.number}`);

  const answeredAsync = async (...items: readonly ChatPullRequest[]): Promise<void> => {
    await Wait.until(() => expect(items.every(t => PullRequestActings.of(context).actingOf(t.item.reference).actions() !== null)).toBe(true));
    await Promise.resolve();
  };

  beforeEach(() => {
    context = new FakeWindowPartContext();
    timer = new ManualPullRequestTimer();
    reads = new MergeReads(context, timer);
  });

  afterEach(() => {
    PullRequestActings.release(context);
    PullRequestWatch.release(context);
  });

  it("asks again about the others of a repository once one of its pull requests has left the whole list", async () => {
    const [one, two, other] = [itemOf("app", 1), itemOf("app", 2), itemOf("site", 3)];
    answer(null);
    reads.follow([one, two, other], true);
    await answeredAsync(one, two, other);
    expect(asked()).toEqual(["app 1", "app 2", "site 3"]);
    reads.follow([two, other], false);
    reads.follow([one, two, other], true);
    expect(asked()).toHaveLength(3);
    reads.follow([two, other], true);
    reads.follow([two, other], true);

    expect(asked().slice(3)).toEqual(["app 2"]);
  });

  it("asks once more a little later while GitHub doesn't know yet, and then waits for the next read", async () => {
    const [item, later] = [itemOf("app", 1), itemOf("app", 2)];
    answer(PullRequestBlock.NotKnown);
    reads.follow([item], true);
    await Wait.until(() => expect(timer.waits).toEqual([Resources.mergeReadAgainDelay]));
    timer.fire();
    expect(asked()).toEqual(["app 1", "app 1"]);
    reads.follow([item, later], true);
    await Wait.until(() => expect(timer.waits).toHaveLength(2));
    timer.fire();

    expect(asked()).toEqual(["app 1", "app 1", "app 2", "app 2"]);
  });

  it("asks no second time about one that was read again or is no longer followed", async () => {
    answer(PullRequestBlock.NotKnown);
    reads.follow([itemOf("app", 1)], true);
    await Wait.until(() => expect(timer.waits).toHaveLength(1));
    reads.follow([], false);
    timer.fire();

    expect(asked()).toHaveLength(1);
  });
});
