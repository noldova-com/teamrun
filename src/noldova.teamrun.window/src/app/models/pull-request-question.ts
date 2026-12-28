/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type HostItem, type MergeMethod, type MergeRule, PullRequestAction, type PullRequestActions, ReferenceState } from "@noldova/git.hosting.protocol";

import { PullRequestOffer } from "./pull-request-offer";

export class PullRequestQuestion {
  public readonly action: PullRequestAction;
  public readonly commitId: string;
  public readonly baseBranch: string;
  public readonly mergeMethod: MergeMethod | null;
  public readonly skippedRules: readonly MergeRule[];
  public readonly isNamed: boolean;
  public readonly refusal: string | null;

  private constructor(action: PullRequestAction, commitId: string, baseBranch: string, mergeMethod: MergeMethod | null, skippedRules: readonly MergeRule[],
    isNamed: boolean, refusal: string | null) {
    this.action = action;
    this.commitId = commitId;
    this.baseBranch = baseBranch;
    this.mergeMethod = mergeMethod;
    this.skippedRules = [...skippedRules];
    this.isNamed = isNamed;
    this.refusal = refusal;
  }

  public get isLast(): boolean {
    return this.isNamed || this.skippedRules.length === 0;
  }

  public get isReview(): boolean {
    return this.action === PullRequestAction.Approve || this.action === PullRequestAction.RequestChanges;
  }

  public static of(action: PullRequestAction, mergeMethod: MergeMethod | null, actions: PullRequestActions): PullRequestQuestion {
    const isMerge = action === PullRequestAction.Merge;
    const isPossible = isMerge
      ? actions.mergeMethods.some(t => t === mergeMethod) && (actions.unmetRules.length === 0 || actions.canSkipRules)
      : action === PullRequestAction.Close ? actions.canClose : Object.isNull(actions.reviewBlock);
    const rules = isMerge && isPossible ? actions.unmetRules : [];
    const refusal = isPossible ? null : PullRequestOffer.refusalOf(action, actions);
    return new PullRequestQuestion(action, actions.commitId, actions.baseBranch, isMerge ? mergeMethod : null, rules, false, refusal);
  }

  public named(): PullRequestQuestion {
    return new PullRequestQuestion(this.action, this.commitId, this.baseBranch, this.mergeMethod, this.skippedRules, true, this.refusal);
  }

  public isDoneIn(item: HostItem): boolean {
    return this.action === PullRequestAction.Merge ? item.state === ReferenceState.Merged && item.changes?.headCommit === this.commitId
      : item.state === ReferenceState.Closed;
  }
}
