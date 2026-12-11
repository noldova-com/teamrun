/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type BranchPullRequest, CheckState, type HostItem, type ReviewDecision } from "@noldova/git.hosting.protocol";

export class ChatPullRequest {
  public readonly item: HostItem;
  public readonly checksState: CheckState | null;
  public readonly reviewDecision: ReviewDecision;

  public constructor(item: HostItem, checksState: CheckState | null, reviewDecision: ReviewDecision) {
    this.item = item;
    this.checksState = checksState;
    this.reviewDecision = reviewDecision;
  }

  public get isChecking(): boolean {
    return this.checksState === CheckState.Queued || this.checksState === CheckState.Running;
  }

  public static of(answer: BranchPullRequest): ChatPullRequest | null {
    return Object.isNull(answer.pullRequest) || Object.isNull(answer.reviewDecision) ? null
      : new ChatPullRequest(answer.pullRequest, answer.checksState, answer.reviewDecision);
  }
}
