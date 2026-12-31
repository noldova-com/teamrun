/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type BranchPullRequest, CheckState, type HostCheck, type HostItem, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { ReviewDecisionMissingException } from "../exceptions/review-decision-missing.exception";

export class ChatPullRequest {
  public readonly item: HostItem;
  public readonly checksState: CheckState | null;
  public readonly reviewDecision: ReviewDecision | null;
  public readonly failedChecks: readonly HostCheck[];

  public constructor(item: HostItem, checksState: CheckState | null, reviewDecision: ReviewDecision | null, failedChecks: readonly HostCheck[]) {
    this.item = item;
    this.checksState = checksState;
    this.reviewDecision = reviewDecision;
    this.failedChecks = [...failedChecks];
  }

  public get isOpen(): boolean {
    return this.item.state === ReferenceState.Open || this.item.state === ReferenceState.Draft;
  }

  public get isFailing(): boolean {
    return this.checksState === CheckState.Failed;
  }

  public get isChecking(): boolean {
    return this.checksState === CheckState.Queued || this.checksState === CheckState.Running;
  }

  public get commit(): string | null {
    return this.item.changes?.headCommit ?? null;
  }

  public get canBeReady(): boolean {
    const isReviewed = !Object.isNull(this.reviewDecision) && this.reviewDecision !== ReviewDecision.ChangesRequested;
    return this.item.state === ReferenceState.Open && isReviewed && !this.isFailing && !this.isChecking;
  }

  public get reviewLabel(): string | null {
    return Object.isNull(this.reviewDecision) ? null : Resources.teammateReviewLabels[this.reviewDecision];
  }

  public static ofItem(item: HostItem): ChatPullRequest {
    return new ChatPullRequest(item, null, null, []);
  }

  public static of(answer: BranchPullRequest): ChatPullRequest | null {
    const pullRequest = answer.pullRequest;
    if (Object.isNull(pullRequest))
      return null;
    if (Object.isNull(answer.reviewDecision))
      throw new ReviewDecisionMissingException(pullRequest.url);
    return new ChatPullRequest(pullRequest, answer.checksState, answer.reviewDecision, answer.checks.filter(t => t.state === CheckState.Failed));
  }
}
