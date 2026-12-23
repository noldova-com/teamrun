/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MentionResolver, TeammateMention } from "@noldova/teamrun.protocol";

import { MessageQuote } from "../../../src/app/models/message-quote";

describe("MessageQuote", () => {
  const teammates = [new TeammateMention("alice", "Alice"), new TeammateMention("bob", "Bob Stone")];

  it.each([
    ["one line", "Ship it today.", "> Ship it today.\n\n"],
    ["several lines with an empty one between", "First.\n\nSecond.\nThird.", "> First.\n> \n> Second.\n> Third.\n\n"],
    ["a code block", "```ts\nconst a = 1;\n\nrun(a);\n```", "> ```ts\n> const a = 1;\n> \n> run(a);\n> ```\n\n"],
    ["a list", "- one\n  - two\n- three", "> - one\n>   - two\n> - three\n\n"],
    ["a quote", "> Said before.", "> > Said before.\n\n"]
  ])("puts every line of %s in a quote, with an empty line after it", (_name, markdown, expected) => {
    expect(MessageQuote.of(markdown, teammates)).toBe(expected);
  });

  it.each([
    ["a name", "Ask @Alice first.", "> Ask \\@Alice first.\n\n"],
    ["two names, one of two words", "@Bob Stone, @Alice: look.", "> \\@Bob Stone, \\@Alice: look.\n\n"],
    ["a kept mention", "Ask [@Alice](mention:alice) first.", "> Ask [\\@Alice](mention:alice) first.\n\n"],
    ["a name after a code block", "```\n@Alice\n```\n@Alice", "> ```\n> @Alice\n> ```\n> \\@Alice\n\n"]
  ])("starts no one for %s in the quoted text, and still starts who is named under it", (_name, markdown, expected) => {
    const quote = MessageQuote.of(markdown, teammates);

    expect(quote).toBe(expected);
    expect(MentionResolver.resolve(quote, teammates)).toEqual([]);
    expect(MentionResolver.resolve(`${quote}@Alice agreed`, teammates).map(t => t.teammateId)).toEqual(["alice"]);
  });

  it("leaves a name nobody has, and a name in code, as they are", () => {
    expect(MessageQuote.of("See @angular/core, @Nobody and `@Alice`.", teammates)).toBe("> See @angular/core, @Nobody and `@Alice`.\n\n");
  });

  it.each([
    ["an empty text", "", 0, "> a"],
    ["the start of a line", "one\n", 4, "> a"],
    ["the middle of a line", "one two", 3, "\n> a"]
  ])("starts a line of its own at %s", (_name, text, position, expected) => {
    expect(MessageQuote.at(text, position, "> a")).toBe(expected);
  });
});
