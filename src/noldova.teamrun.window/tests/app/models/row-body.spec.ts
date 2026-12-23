/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RowBody } from "../../../src/app/models/row-body";
import { FakeLinkReferenceSource } from "../../fixtures/fake-link-reference-source.fixture";

describe("RowBody", () => {
  const known = "0192e4f0-7c1a-7b2e-9d3f-111111111111";
  const body = new RowBody(t => t === known ? "Release plan" : null, null);

  it.each([
    "Check [the guide](https://example.com/guide).", "Check [the guide](docs/guide.md).", "Check [the chat](teamrun-chat:c1).", "See ![a trail](trail.png).",
    "Check <https://example.com>.", "Check https://example.com/guide.", "Check www.example.com.", "Check example.com today.", "Check claude.ai/code today.",
    "Write to ana@example.com.", `Ask in ${known}.`
  ])("finds the link in %s", text => {
    expect(body.hasLink(text)).toBe(true);
  });

  it.each([
    "Check **the guide** and _the plan_.", "Check `https://example.com`.", "Check `[the guide](docs/guide.md)`.", "Check \\[the guide\\](docs/guide.md).",
    "Check src/app/main.ts and README.md.", "Ask in 0192e4f0-7c1a-7b2e-9d3f-222222222222.", "It took 1.5 s [again] (twice).", "See #42."
  ])("finds no link in %s", text => {
    expect(body.hasLink(text)).toBe(false);
  });

  it("finds a reference only where its source knows it", () => {
    const referring = new RowBody(() => null, new FakeLinkReferenceSource(new Map(), new Map([["#42", "https://example.com/42"]])));

    expect(["See #42.", "See #43.", "See `#42`."].map(t => referring.hasLink(t))).toEqual([true, false, false]);
  });

  it.each([
    { name: "its first line shown whole", text: "Check **it**.\nThen go.", title: "Check it.", opened: "Then go." },
    { name: "blank lines after its first", text: "Check it.\r\n \r\n\n  - Then go.", title: "Check it.", opened: "  - Then go." },
    { name: "one line", text: "Check it.", title: "Check it.", opened: "Check it." },
    { name: "one line and blank ones", text: "Check it.\n \n", title: "Check it.", opened: "Check it.\n \n" },
    { name: "more than its title in the first line", text: "Check it. Then go.\nDone.", title: "Check it.", opened: "Check it. Then go.\nDone." },
    { name: "another title", text: "Check it.\nThen go.", title: "Then go.", opened: "Check it.\nThen go." },
    { name: "a link in its first line", text: "Check [it](a.md).\nThen go.", title: "Check it.", opened: "Check [it](a.md).\nThen go." },
    { name: "a code block at its start", text: "```\nCheck it.\n```", title: "```", opened: "```\nCheck it.\n```" },
    { name: "a table at its start", text: "Name | Size\n--- | ---\na | 1", title: "Name | Size", opened: "Name | Size\n--- | ---\na | 1" },
    { name: "an underlined heading at its start", text: "Plan\n====\nThen go.", title: "Plan", opened: "Plan\n====\nThen go." }
  ])("opens a thought with $name", ({ text, title, opened }) => {
    expect(body.openedThought(text, title)).toBe(opened);
  });

  it("calls a thought or a message whole only when its row says every word and it has no link", () => {
    expect([["Check **it**.", "Check it."], ["Check [it](a.md).", "Check it."], ["Check it. Then go.", "Check it."]].map(([text = "", shown = ""]) => body.isWholeThought(text, shown)))
      .toEqual([true, false, false]);
    expect(["Check it.", "Check https://example.com.", "Check it.\nThen go."].map(t => body.isWholeMessage(t))).toEqual([true, false, false]);
  });
});
