/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageQuote } from "../../../src/app/models/message-quote";

describe("MessageQuote", () => {
  it.each([
    ["one line", "Ship it today.", "> Ship it today.\n\n"],
    ["several lines with an empty one between", "First.\n\nSecond.\nThird.", "> First.\n> \n> Second.\n> Third.\n\n"],
    ["a code block", "```ts\nconst a = 1;\n\nrun(a);\n```", "> ```ts\n> const a = 1;\n> \n> run(a);\n> ```\n\n"],
    ["a list", "- one\n  - two\n- three", "> - one\n>   - two\n> - three\n\n"],
    ["a quote", "> Said before.", "> > Said before.\n\n"]
  ])("puts every line of %s in a quote, with an empty line after it", (_name, markdown, expected) => {
    expect(MessageQuote.of(markdown)).toBe(expected);
  });

  it.each([
    ["an empty text", "", 0, "> a"],
    ["the start of a line", "one\n", 4, "> a"],
    ["the middle of a line", "one two", 3, "\n> a"]
  ])("starts a line of its own at %s", (_name, text, position, expected) => {
    expect(MessageQuote.at(text, position, "> a")).toBe(expected);
  });

  it("takes the marks off names in quoted lines and keeps the others", () => {
    expect(MessageQuote.withoutMentions("[@Bob](mention:b)\n> ask [@Alice](mention:a)\n[@Alice](mention:a)")).toBe("[@Bob](mention:b)\n> ask @Alice\n[@Alice](mention:a)");
    expect(["", "> @Alice", "[@Alice](mention:a) > 1"].map(t => MessageQuote.withoutMentions(t))).toEqual(["", "> @Alice", "[@Alice](mention:a) > 1"]);
  });
});
