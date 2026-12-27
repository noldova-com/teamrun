/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { KeptComposerDraftService } from "../../../src/app/services/kept-composer-draft.service";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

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

  it("removes what an earlier version kept by a group's recipients, and nothing else", () => {
    const current = { "organization:o1:department:d1": "For the department", "a+b": "Kept" };
    localStorage.setItem(key, JSON.stringify({ "organization:o1:t1,t2": "Old", "organization:o1:": "Older", ...current }));
    const drafts = new KeptComposerDraftService();
    const cleaned = localStorage.getItem(key);
    const write = vi.spyOn(Storage.prototype, "setItem");
    const again = new KeptComposerDraftService();

    expect([cleaned, write.mock.calls, textOf(drafts, "organization:o1:department:d1"), textOf(again, "a+b")])
      .toEqual([JSON.stringify(current), [], "For the department", "Kept"]);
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

  it("keeps a draft's files while the window lives, and lets them go once the draft holds none", () => {
    const drafts = new KeptComposerDraftService();
    const plan = new PickedAttachment(new File(["a"], "plan.txt"));
    drafts.open("a+b").edit(new ComposerDraft("a+b", "Look at this", [plan]));
    const again = drafts.open("a+b");
    const kept = [again.take().text, again.take().attachments[0] === plan, again.takeMissing()];

    again.edit(new ComposerDraft("a+b", "", []));

    expect([kept, drafts.open("a+b").take().attachments, localStorage.getItem(key)]).toEqual([["Look at this", true, null], [], "{}"]);
  });

  it("says once after a reload which files are gone, and keeps the text", () => {
    const file = new PickedAttachment(new File(["a"], "plan.txt"));
    new KeptComposerDraftService().open("a+b").edit(new ComposerDraft("a+b", "Look at this", [file]));
    const reloaded = new KeptComposerDraftService();
    const draft = reloaded.open("a+b");
    const shown = [draft.take().text, draft.take().attachments, draft.takeMissing()];

    expect([shown, reloaded.open("a+b").takeMissing(), JSON.parse(localStorage.getItem(key) ?? "null")])
      .toEqual([["Look at this", [], ["plan.txt"]], null, { "a+b": "Look at this" }]);
  });

  it("skips a stored draft without a text or a list of files, and a file without a name", () => {
    localStorage.setItem(key, JSON.stringify({ a: { files: ["x"] }, b: { text: "Kept" }, c: { text: "Kept", files: "x" }, d: { text: "Kept", files: [1, "plan.txt"] } }));
    const drafts = new KeptComposerDraftService();

    expect([["a", "b", "c", "d"].map(t => textOf(drafts, t)), drafts.open("d").takeMissing()]).toEqual([["", "", "", "Kept"], ["plan.txt"]]);
  });

  it("is one for all composers of a window part", () => {
    const context = SampleData.createContext();

    expect([KeptComposerDraftService.of(context) === KeptComposerDraftService.of(context),
      KeptComposerDraftService.of(context) === KeptComposerDraftService.of(SampleData.createContext())]).toEqual([true, false]);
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
