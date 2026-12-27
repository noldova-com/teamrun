/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type MergeMethod, PullRequestAction, PullRequestBlock, type PullRequestActions } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";

export class PullRequestOffer {
  public readonly canReview: boolean;
  public readonly canClose: boolean;
  public readonly skipsRules: boolean;
  public readonly methods: readonly MergeMethod[];
  public readonly notes: readonly string[];

  private constructor(actions: PullRequestActions) {
    const isRuled = actions.unmetRules.length > 0;
    this.canReview = Object.isNull(actions.reviewBlock);
    this.canClose = actions.canClose;
    this.skipsRules = isRuled && actions.canSkipRules;
    this.methods = isRuled && !actions.canSkipRules ? [] : actions.mergeMethods;
    this.notes = [
      ...actions.reviewBlock === PullRequestBlock.Own ? [Resources.actingOwnNote] : [],
      ...PullRequestOffer.mergeNotesOf(actions)
    ];
  }

  public static of(actions: PullRequestActions | null): PullRequestOffer | null {
    if (Object.isNull(actions))
      return null;
    const offer = new PullRequestOffer(actions);
    return offer.canReview || offer.canClose || offer.methods.length > 0 ? offer : null;
  }

  public static refusalOf(action: PullRequestAction, actions: PullRequestActions): string {
    if (actions.mergeBlock === PullRequestBlock.NotOpen)
      return Resources.actingEnded;
    if (action !== PullRequestAction.Merge)
      return Resources.actingNotAllowed;
    return PullRequestOffer.mergeNotesOf(actions)[0] ?? (actions.mergeMethods.length > 0 ? Resources.actingMethodGone : Resources.actingNotAllowed);
  }

  private static mergeNotesOf(actions: PullRequestActions): readonly string[] {
    if (Object.isNull(actions.mergeBlock))
      return actions.unmetRules.length > 0 && !actions.canSkipRules
        ? [Resources.formatActingCannotMerge(Resources.listActingRules(actions.unmetRules, Resources.actingNamedRules))] : [];
    const note = Resources.actingMergeNotes[actions.mergeBlock];
    return Object.isUndefined(note) ? [] : [note];
  }
}
