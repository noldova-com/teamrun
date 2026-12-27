/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { ReturnedDrafts } from "../../../src/app/models/returned-drafts";

describe("ReturnedDrafts", () => {
  it("holds the drafts that came back above the rest in the order they were sent, and leaves the one it was made from as it was", () => {
    const draft = (text: string): ComposerDraft => new ComposerDraft("c1", text, []);
    const empty = new ReturnedDrafts(draft("Rest"));
    const later = empty.with(2, draft("Second"));
    const both = later.with(1, draft("First")).with(10, draft("Tenth"));

    expect([empty, later, both].map(t => t.content.text)).toEqual(["Rest", "Second\n\nRest", "First\n\nSecond\n\nTenth\n\nRest"]);
  });
});
