/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReplyFold } from "../../../src/app/models/reply-fold";

describe("ReplyFold", () => {
  const fold = (folded: readonly number[], answers: readonly number[], isLastTextOnly: boolean = true): ReplyFold =>
    new ReplyFold(isLastTextOnly, new Set(folded), new Set(answers));

  it("shows every answer that was folded, folds only texts newer than the last one read, and stays itself when neither changes", () => {
    const held = fold([1, 2, 3], [0]);
    const next = held.withNewFolds(fold([0, 3, 5], [1, 2]), 4);

    expect([[...next.foldedKeys], [...next.answers]]).toEqual([[3, 5], [1, 2]]);
    expect([held.withNewFolds(fold([1, 2, 3, 4], [0]), 4), held.withNewFolds(fold([5], [1], false), 4)]).toEqual([held, held]);
  });
});
