/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptComposerDraftService } from "../../../src/app/services/kept-composer-draft.service";
import { Resources } from "../../../src/resources";

describe("KeptComposerDraftService", () => {
  const key = Resources.keptComposerDraftsStorageKey;
  const textOf = (drafts: KeptComposerDraftService, id: string): string => drafts.open(id).take().text;
  const keep = (drafts: KeptComposerDraftService, id: string, text: string): void => drafts.open(id).edit(new ComposerDraft(id, text, []));

  beforeEach(() => {
    localStorage.removeItem(key);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(key);
  });

  it("keeps each recipient set's text and drops one without touching the others", () => {
    const drafts = new KeptComposerDraftService();
    keep(drafts, "a+b", "For both");
    keep(drafts, "c", "For one");
    keep(drafts, "a+b", "");
    keep(drafts, "gone", "");

    expect([textOf(drafts, "a+b"), textOf(drafts, "c"), JSON.parse(localStorage.getItem(key) ?? "null")])
      .toEqual(["", "For one", { c: "For one" }]);
  });

  it("restores no draft from stored text that isn't JSON, and replaces it on the next change", () => {
    localStorage.setItem(key, "{not json");
    const drafts = new KeptComposerDraftService();

    expect(textOf(drafts, "a+b")).toBe("");
    keep(drafts, "a+b", "Fresh");
    expect(localStorage.getItem(key)).toBe(JSON.stringify({ "a+b": "Fresh" }));
  });

  it("skips stored values that aren't text, and a stored value that isn't an object", () => {
    const drafts = new KeptComposerDraftService();
    localStorage.setItem(key, JSON.stringify({ "a+b": 3, c: "Kept", d: null }));
    const kept = [textOf(drafts, "a+b"), textOf(drafts, "c"), textOf(drafts, "d")];
    localStorage.setItem(key, JSON.stringify(["Not", "drafts"]));

    expect([kept, textOf(drafts, "0")]).toEqual([["", "Kept", ""], ""]);
  });

  it("goes on when the storage refuses a change", () => {
    const drafts = new KeptComposerDraftService();
    keep(drafts, "c", "Earlier");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });

    expect(() => keep(drafts, "c", "Later")).not.toThrow();
    expect(() => keep(drafts, "c", "")).not.toThrow();
    expect(textOf(drafts, "c")).toBe("Earlier");
  });
});
