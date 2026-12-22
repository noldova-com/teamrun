/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AnswerSuggestion } from "../../../src/app/models/answer-suggestion";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";

describe("AnswerSuggestion", () => {
  const flag = SampleFlags.suggesting("f1", "Release today?", "Yes.");
  const partsOf = (suggestion: AnswerSuggestion): readonly (string | number)[] =>
    [suggestion.text, suggestion.position, suggestion.inserted, suggestion.text.slice(suggestion.start, suggestion.end)];

  it("goes under the draft, after the quote and a name it needs", () => {
    expect([AnswerSuggestion.under("Draft", flag, undefined, "Yes."), AnswerSuggestion.under("", flag, "Alice", "Yes.")].map(partsOf)).toEqual([
      ["Draft\n\n> Release today?\n\nYes.", 5, "\n\n> Release today?\n\nYes.", "Yes."],
      ["> Release today?\n\n@Alice\n\nYes.", 0, "> Release today?\n\n@Alice\n\nYes.", "Yes."]
    ]);
  });

  it("goes above a draft it can't follow, with the name first", () => {
    expect([AnswerSuggestion.above("```\nnpm test", flag, "Alice", "Yes."), AnswerSuggestion.above("", flag, "Alice", "Yes.")].map(partsOf)).toEqual([
      ["@Alice\n\n> Release today?\n\nYes.\n\n```\nnpm test", 0, "@Alice\n\n> Release today?\n\nYes.\n\n", "Yes."],
      ["@Alice\n\n> Release today?\n\nYes.", 0, "@Alice\n\n> Release today?\n\nYes.", "Yes."]
    ]);
  });

  it("leaves the name out above a draft too when nobody needs it", () => {
    expect(partsOf(AnswerSuggestion.above("```\nnpm test", flag, undefined, "Yes.")))
      .toEqual(["> Release today?\n\nYes.\n\n```\nnpm test", 0, "> Release today?\n\nYes.\n\n", "Yes."]);
  });

  it("gives the text that's left when the answer is replaced", () => {
    expect([AnswerSuggestion.under("Draft", flag, "Alice", "Yes.").rest, AnswerSuggestion.above("`Draft", flag, "Alice", "Yes.").rest])
      .toEqual(["Draft\n\n> Release today?\n\n@Alice\n\n", "@Alice\n\n> Release today?\n\n\n\n`Draft"]);
  });

  it("knows a draft that ends in code that isn't finished", () => {
    expect(["", "Draft @end", "```\nnpm test\n```", "Run `npm test`", "```\nnpm test", "~~~\nnpm test", "Run `npm test", "```\n@end"].map(t => AnswerSuggestion.endsInCode(t)))
      .toEqual([false, false, false, false, true, true, true, true]);
  });
});
