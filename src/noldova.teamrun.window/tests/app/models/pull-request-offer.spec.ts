/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MergeMethod, MergeRule, MergeRuleKind, PullRequestAction, PullRequestActions, PullRequestBlock } from "@noldova/git.hosting.protocol";

import { PullRequestOffer } from "../../../src/app/models/pull-request-offer";
import { Resources } from "../../../src/resources";

describe("PullRequestOffer", () => {
  const failed = new MergeRule(MergeRuleKind.FailedCheck, "Windows x64");
  const review = new MergeRule(MergeRuleKind.MissingReview);
  const offerOf = (reviewBlock: PullRequestBlock | null, mergeBlock: PullRequestBlock | null, canClose: boolean = true, rules: readonly MergeRule[] = [],
    canSkip: boolean = false): PullRequestOffer | null => PullRequestOffer.of(new PullRequestActions("a".repeat(40), "main", reviewBlock, mergeBlock,
    Object.isNull(mergeBlock) ? [MergeMethod.Squash, MergeMethod.Rebase] : [], rules, canSkip, canClose, null));

  it("offers nothing before the read and to an account that may do nothing", () => {
    expect([PullRequestOffer.of(null), offerOf(PullRequestBlock.NoRight, PullRequestBlock.NoRight, false)]).toEqual([null, null]);
  });

  it("offers what the account may do, and says why it can't approve its own", () => {
    expect(offerOf(null, null)).toEqual(expect.objectContaining({ canReview: true, canClose: true, skipsRules: false, methods: ["Squash", "Rebase"], notes: [] }));
    expect(offerOf(PullRequestBlock.Own, null)).toEqual(expect.objectContaining({ canReview: false, notes: [Resources.actingOwnNote] }));
    expect(offerOf(PullRequestBlock.NoRight, null, false)?.methods).toEqual(["Squash", "Rebase"]);
  });

  it("offers a merge past the rules only to an account that may skip them, and else says what is missing", () => {
    expect(offerOf(null, null, true, [failed, review], true)).toEqual(expect.objectContaining({ skipsRules: true, methods: ["Squash", "Rebase"], notes: [] }));
    expect(offerOf(null, null, true, [failed, review])).toEqual(expect.objectContaining({ skipsRules: false, methods: [],
      notes: ["It can't merge yet: the check “Windows x64” failed and an approving review is missing."] }));
  });

  it("says why a pull request can't merge where the person can do something about it", () => {
    const notes = [PullRequestBlock.Draft, PullRequestBlock.Conflict, PullRequestBlock.Queue, PullRequestBlock.NotKnown, PullRequestBlock.NoRight]
      .map(t => offerOf(null, t)?.notes.length);

    expect(notes).toEqual([1, 1, 1, 1, 0]);
  });

  it("gives a reason for each action that isn't possible any more", () => {
    const actionsOf = (mergeBlock: PullRequestBlock | null, methods: readonly MergeMethod[] = []): PullRequestActions =>
      new PullRequestActions("a".repeat(40), "main", mergeBlock, mergeBlock, methods, [], false, false, null);
    const refusals = [PullRequestBlock.NotOpen, PullRequestBlock.Draft, PullRequestBlock.NoRight]
      .map(t => PullRequestOffer.refusalOf(PullRequestAction.Merge, actionsOf(t)));

    expect(refusals).toEqual([Resources.actingEnded, "It can't merge yet: it's a draft.", Resources.actingNotAllowed]);
    expect(PullRequestOffer.refusalOf(PullRequestAction.Merge, actionsOf(null, [MergeMethod.Squash]))).toBe(Resources.actingMethodGone);
    expect([PullRequestBlock.NotOpen, PullRequestBlock.NoRight].map(t => PullRequestOffer.refusalOf(PullRequestAction.Approve, actionsOf(t))))
      .toEqual([Resources.actingEnded, Resources.actingNotAllowed]);
  });
});
