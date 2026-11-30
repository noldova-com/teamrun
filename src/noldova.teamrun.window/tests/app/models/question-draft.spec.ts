/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { QuestionDraft } from "../../../src/app/models/question-draft";

describe("QuestionDraft", () => {
  it("has changes only once a pick or some text is in it", () => {
    const draft = new QuestionDraft();
    const states = [draft.hasChanges];

    draft.picks.set(new Map([["platform", []]]));
    draft.texts.set(new Map([["notes", ""]]));
    states.push(draft.hasChanges);
    draft.picks.set(new Map([["platform", ["Web"]]]));
    states.push(draft.hasChanges);
    draft.picks.set(new Map());
    draft.texts.set(new Map([["notes", "Soon"]]));
    states.push(draft.hasChanges);

    expect(states).toEqual([false, false, true, true]);
  });
});
