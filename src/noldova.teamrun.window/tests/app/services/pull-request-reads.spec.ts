/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { BranchPullRequest, CheckState, HostCheck, HostingNames, HostPullRequestBatch, HostPullRequestBatchEntry, PullRequestBatchQuery, PullRequestReadFailure,
  ReferenceState } from "@noldova/git.hosting.protocol";

import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { PullRequestReads } from "../../../src/app/services/pull-request-reads";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestBatches } from "../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("PullRequestReads", () => {
  const branch = new PullRequestBranch("GitHub.com", "noldova-com/app", "feature");
  const enterprise = new PullRequestBranch("github.example.com", "noldova-com/app", "feature");
  const answered = HostPullRequestBatchEntry.answered(new BranchPullRequest(PullRequestSamples.item("app", 7, ReferenceState.Open),
    [new HostCheck("build", CheckState.Failed, null)]));
  let context: FakeWindowPartContext;
  let reads: PullRequestReads;

  const answer = (references: readonly HostPullRequestBatchEntry[], branches: readonly HostPullRequestBatchEntry[]): void => {
    context.answerModule(PullRequestBatches.method, () => new HostPullRequestBatch(references, branches).toJson());
  };

  beforeEach(() => {
    context = new FakeWindowPartContext();
    reads = new PullRequestReads(context);
  });

  it("asks for all that github.com is asked at one time in one request, and gives each its own answer", async () => {
    answer([answered], [answered, HostPullRequestBatchEntry.answered(new BranchPullRequest(null, []))]);
    const [first, second, numbered] = await Promise.all([reads.readBranchAsync(branch), reads.readBranchAsync(branch), reads.readNumberAsync(branch, 7)]);

    expect([first?.item.title, first?.isFailing, second, numbered?.item.title, numbered?.isFailing]).toEqual(["Change 7", true, null, "Change 7", true]);
    expect(context.requests).toHaveLength(1);
    const query = PullRequestBatchQuery.fromJson(context.requests[0]?.parameters);
    expect([query.references.map(t => [t.text, t.place]), query.branches.map(t => [t.host, t.path, t.branch])])
      .toEqual([[["noldova-com/app#7", null]], [["GitHub.com", "noldova-com/app", "feature"], ["GitHub.com", "noldova-com/app", "feature"]]]);
  });

  it("asks github.com for a fork's pull request by its number, and another host by its branch", async () => {
    const fork = PullRequestBranch.recorded("github.com", "noldova-com/app", "dev/app:feature", 7);
    answer([answered], []);
    context.answerModule("git-github.readBranchPullRequest", () => new BranchPullRequest(PullRequestSamples.item("app", 8, ReferenceState.Open), []).toJson());

    const cloud = await reads.readBranchAsync(fork);
    const own = await reads.readBranchAsync(PullRequestBranch.recorded("github.example.com", "noldova-com/app", "dev/app:feature", 8));

    expect([cloud?.item.reference.number, own?.item.reference.number]).toEqual([7, 8]);
    expect(PullRequestBatches.sizes(context)).toEqual([[0, 1]]);
    expect([fork.key, PullRequestBranch.recorded("github.com", "noldova-com/app", "feature", 7).key])
      .toEqual(["github.com/noldova-com/app:dev/app:feature#7", "github.com/noldova-com/app:feature"]);
  });

  it("sends as many requests as the batch's limit needs", async () => {
    context.answerModule(PullRequestBatches.method, t => new HostPullRequestBatch([], PullRequestBatchQuery.fromJson(t).branches.map(() => answered)).toJson());
    const all = await Promise.all(Array.from({ length: PullRequestBatchQuery.maximumCount + 1 }, () => reads.readBranchAsync(branch)));

    expect(all.map(t => t?.item.reference.number)).toEqual(all.map(() => 7));
    expect(PullRequestBatches.sizes(context)).toEqual([[PullRequestBatchQuery.maximumCount, 0], [1, 0]]);
  });

  it("finds no pull request for a number GitHub doesn't have, and fails for a repository it doesn't show, without a sign-in or without an answer", async () => {
    answer([HostPullRequestBatchEntry.failed(PullRequestReadFailure.NotFound), HostPullRequestBatchEntry.failed(PullRequestReadFailure.SignedOut)], []);
    const [none, hidden] = await Promise.allSettled([reads.readNumberAsync(branch, 7), reads.readNumberAsync(branch, 8)]);
    expect(none).toEqual({ status: "fulfilled", value: null });
    expect(hidden).toMatchObject({ status: "rejected", reason: { name: "PullRequestDeniedException", message: "Sign in to GitHub to see it." } });

    answer([], [HostPullRequestBatchEntry.failed(PullRequestReadFailure.NotFound), HostPullRequestBatchEntry.failed(PullRequestReadFailure.SignedOut),
      HostPullRequestBatchEntry.failed(PullRequestReadFailure.Unavailable), HostPullRequestBatchEntry.failed(PullRequestReadFailure.RateLimited, 5_000)]);
    const [missing, signedOut, unavailable, limited] = await Promise.allSettled([1, 2, 3, 4].map(() => reads.readBranchAsync(branch)));

    expect(missing).toMatchObject({ status: "rejected",
      reason: { name: "PullRequestDeniedException", message: "GitHub finds no such repository for your sign-in." } });
    expect(signedOut).toMatchObject({ status: "rejected", reason: { name: "PullRequestDeniedException", message: "Sign in to GitHub to see it." } });
    expect(unavailable).toMatchObject({ status: "rejected", reason: { message: "GitHub gave no usable answer." } });
    expect(limited).toMatchObject({ status: "rejected",
      reason: { message: "GitHub's rate limit is used up.", details: { [HostingNames.rateLimitedUntilDetail]: 5_000 } } });
  });

  it("fails every read of an answer with another number of pull requests, and of a request that fails", async () => {
    answer([], [answered]);
    const short = await Promise.allSettled([reads.readBranchAsync(branch), reads.readBranchAsync(branch)]);
    expect(short.map(t => t.status)).toEqual(["rejected", "rejected"]);

    context.answerModule(PullRequestBatches.method, () => Promise.reject(PullRequestSamples.failure("offline")));
    await expect(reads.readBranchAsync(branch)).rejects.toThrow("offline");
    await expect(reads.readNumberAsync(branch, 7)).rejects.toThrow("offline");
  });

  it("asks another host for one pull request at a time, naming that host", async () => {
    context.answerModule("git-github.readBranchPullRequest", () => new BranchPullRequest(null, []).toJson())
      .answerModule("git-github.readReference", () => PullRequestSamples.item("app", 7, ReferenceState.Open).toJson());

    expect(await reads.readBranchAsync(enterprise)).toBeNull();
    expect((await reads.readNumberAsync(enterprise, 7))?.item.title).toBe("Change 7");
    expect(context.requests.map(t => t.method)).toEqual(["git-github.readBranchPullRequest", "git-github.readReference"]);
    expect(context.requests.map(t => JSON.stringify(t.parameters).includes("github.example.com"))).toEqual([true, true]);
  });
});
