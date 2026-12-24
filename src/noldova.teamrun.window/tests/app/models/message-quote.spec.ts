/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageQuote } from "../../../src/app/models/message-quote";
import { QuotePositionCase } from "../../fixtures/quote-position-case.fixture";
import { QuotedTextCase } from "../../fixtures/quoted-text-case.fixture";

describe("MessageQuote", () => {
  it.each([
    new QuotedTextCase("one line", "Ship it today.", "> Ship it today.\n\n"),
    new QuotedTextCase("several lines with an empty one between", "First.\n\nSecond.\nThird.", "> First.\n> \n> Second.\n> Third.\n\n"),
    new QuotedTextCase("a code block", "```ts\nconst a = 1;\n\nrun(a);\n```", "> ```ts\n> const a = 1;\n> \n> run(a);\n> ```\n\n"),
    new QuotedTextCase("a list", "- one\n  - two\n- three", "> - one\n>   - two\n> - three\n\n"),
    new QuotedTextCase("a quote", "> Said before.", "> > Said before.\n\n")
  ])("puts every line of $kind in a quote, with an empty line after it", ({ markdown, quote }) => {
    expect(MessageQuote.of(markdown)).toBe(quote);
  });

  it.each([
    new QuotePositionCase("an empty text", "", 0, "> a"),
    new QuotePositionCase("the start of a line", "one\n", 4, "> a"),
    new QuotePositionCase("the middle of a line", "one two", 3, "\n> a")
  ])("starts a line of its own at $place", ({ text, position, quote }) => {
    expect(MessageQuote.at(text, position, "> a")).toBe(quote);
  });

  it("takes the marks off names in quoted lines and keeps the others", () => {
    expect(MessageQuote.withoutMentions("[@Bob](mention:b)\n> ask [@Alice](mention:a)\n[@Alice](mention:a)")).toBe("[@Bob](mention:b)\n> ask @Alice\n[@Alice](mention:a)");
    expect(["", "> @Alice", "[@Alice](mention:a) > 1"].map(t => MessageQuote.withoutMentions(t))).toEqual(["", "> @Alice", "[@Alice](mention:a) > 1"]);
  });
});
