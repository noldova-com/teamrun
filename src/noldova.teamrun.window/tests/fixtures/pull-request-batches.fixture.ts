/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, HostingNames, HostItem, HostPullRequestBatch, HostPullRequestBatchEntry, type HostReference, PullRequestBatchQuery,
  PullRequestReadFailure, type RepositoryBranch } from "@noldova/git.hosting.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PullRequestSamples } from "./pull-request-samples.fixture";

export class PullRequestBatches {
  public static readonly method: string = "git-github.readPullRequestBatch";

  public static serve(context: FakeWindowPartContext): FakeWindowPartContext {
    return context.answerModule(PullRequestBatches.method, t => PullRequestBatches.answerAsync(context, PullRequestBatchQuery.fromJson(t)))
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork);
  }

  public static sizes(context: FakeWindowPartContext): readonly (readonly number[])[] {
    return context.requests.filter(t => t.method === PullRequestBatches.method).map(t => PullRequestBatchQuery.fromJson(t.parameters))
      .map(t => [t.branches.length, t.references.length]);
  }

  private static async answerAsync(context: FakeWindowPartContext, query: PullRequestBatchQuery): Promise<JsonValue> {
    const outcomes = await Promise.allSettled([
      ...query.references.map(t => PullRequestBatches.referenceAsync(context, t)),
      ...query.branches.map(t => PullRequestBatches.branchAsync(context, t))
    ]);
    const failures = outcomes.flatMap(t => t.status === "rejected" ? [t.reason as unknown] : []);
    const fault = failures.find(t => !(t instanceof RuntimeRequestException)) ?? (failures.length === outcomes.length ? failures[0] : undefined);
    if (!Object.isUndefined(fault))
      throw fault;
    const entries = outcomes.map(t => t.status === "fulfilled" ? t.value : PullRequestBatches.failed(t.reason as RuntimeRequestException));
    return new HostPullRequestBatch(entries.slice(0, query.references.length), entries.slice(query.references.length)).toJson();
  }

  private static async referenceAsync(context: FakeWindowPartContext, reference: HostReference): Promise<HostPullRequestBatchEntry> {
    const item = await context.requestAsync("git-github.readReference", reference.toJson());
    return Object.isNull(item) ? HostPullRequestBatchEntry.failed(PullRequestReadFailure.NotFound)
      : HostPullRequestBatchEntry.answered(new BranchPullRequest(HostItem.fromJson(item), []));
  }

  private static async branchAsync(context: FakeWindowPartContext, branch: RepositoryBranch): Promise<HostPullRequestBatchEntry> {
    if (branch.branch.includes(":"))
      return HostPullRequestBatchEntry.answered(new BranchPullRequest(null, []));
    return HostPullRequestBatchEntry.answered(BranchPullRequest.fromJson(await context.requestAsync("git-github.readBranchPullRequest",
      new BranchQuery(branch.host, branch.path, branch.branch, null).toJson())));
  }

  private static failed(reason: RuntimeRequestException): HostPullRequestBatchEntry {
    const until: unknown = reason.details?.[HostingNames.rateLimitedUntilDetail];
    return Object.isNumber(until) ? HostPullRequestBatchEntry.failed(PullRequestReadFailure.RateLimited, until)
      : HostPullRequestBatchEntry.failed(PullRequestReadFailure.Unavailable);
  }
}
