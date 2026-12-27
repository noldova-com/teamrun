/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type MergeMethod, type MergeRule, PullRequestAction, type PullRequestActions, PullRequestBlock } from "@noldova/git.hosting.protocol";

export class PullRequestQuestion {
  public readonly action: PullRequestAction;
  public readonly commitId: string;
  public readonly baseBranch: string;
  public readonly mergeMethod: MergeMethod | null;
  public readonly skippedRules: readonly MergeRule[];
  public readonly isNamed: boolean;

  private constructor(action: PullRequestAction, commitId: string, baseBranch: string, mergeMethod: MergeMethod | null, skippedRules: readonly MergeRule[],
    isNamed: boolean) {
    this.action = action;
    this.commitId = commitId;
    this.baseBranch = baseBranch;
    this.mergeMethod = mergeMethod;
    this.skippedRules = [...skippedRules];
    this.isNamed = isNamed;
  }

  public get isLast(): boolean {
    return this.isNamed || this.skippedRules.length === 0;
  }

  public static of(action: PullRequestAction, mergeMethod: MergeMethod | null, actions: PullRequestActions): PullRequestQuestion | null {
    const isMerge = action === PullRequestAction.Merge;
    const isPossible = isMerge
      ? actions.mergeMethods.some(t => t === mergeMethod) && (actions.unmetRules.length === 0 || actions.canSkipRules)
      : action === PullRequestAction.Close ? actions.canClose : Object.isNull(actions.reviewBlock);
    return isPossible
      ? new PullRequestQuestion(action, actions.commitId, actions.baseBranch, isMerge ? mergeMethod : null, isMerge ? actions.unmetRules : [], false) : null;
  }

  public named(): PullRequestQuestion {
    return new PullRequestQuestion(this.action, this.commitId, this.baseBranch, this.mergeMethod, this.skippedRules, true);
  }

  public isDoneIn(actions: PullRequestActions, ownReviewId: string | null): boolean {
    return this.action === PullRequestAction.Merge || this.action === PullRequestAction.Close
      ? actions.mergeBlock === PullRequestBlock.NotOpen : actions.ownReviewId !== ownReviewId;
  }
}
