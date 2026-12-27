/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IDraftView } from "../../../src/app/interfaces/i-draft-view";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { KeptComposerDraftService } from "../../../src/app/services/kept-composer-draft.service";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("KeptComposerDraftService", () => {
  const key = Resources.keptComposerDraftsStorageKey;
  const view: IDraftView = { leaveEdit: () => undefined, show: () => void (shows += 1) };
  let shows: number = 0;
  const textOf = (drafts: KeptComposerDraftService, id: string): string => drafts.open(id, view).take().text;
  const keep = (drafts: KeptComposerDraftService, id: string, text: string): void => drafts.open(id, view).edit(new ComposerDraft(id, text, []));

  beforeEach(() => {
    shows = 0;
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

  it("takes over what an earlier version kept by a group's recipients once, and removes it", () => {
    const own = "organization:o1:department:d1";
    localStorage.setItem(key, JSON.stringify({ "organization:o1:t1,t2": "Old", "organization:o1:t3": "Older", "organization:o1:t9": "Nobody's",
      "organization:o2:t1": "Elsewhere", [own]: "New", "organization:o1:everyone:null": "Newer" }));
    const drafts = new KeptComposerDraftService();
    const shown = drafts.open(own, view);
    const closed = drafts.open("organization:o1:everyone:null", view);
    closed.release();

    drafts.takeOver("o1", new Map([["organization:o1:t1,t2", own], ["organization:o1:t3", "organization:o1:everyone:null"]]));
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    localStorage.setItem(key, JSON.stringify({ "organization:o1:t3": "Later" }));
    drafts.takeOver("o1", new Map([["organization:o1:t3", own]]));

    expect([shown.take().text, shows, stored, textOf(drafts, "organization:o1:t3")]).toEqual(["Old\n\nNew", 1,
      { "organization:o2:t1": "Elsewhere", [own]: "Old\n\nNew", "organization:o1:everyone:null": "Older\n\nNewer" }, "Later"]);
  });

  it("writes nothing when an organization has nothing from an earlier version", () => {
    localStorage.setItem(key, JSON.stringify({ "a+b": "Kept", "organization:o2:t1": "Elsewhere" }));
    const write = vi.spyOn(Storage.prototype, "setItem");

    new KeptComposerDraftService().takeOver("o1", new Map());

    expect(write).not.toHaveBeenCalled();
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
    drafts.open("a+b", view).edit(new ComposerDraft("a+b", "Look at this", [plan]));
    const again = drafts.open("a+b", view);
    const kept = [again.take().text, again.take().attachments[0] === plan, again.takeMissing()];

    again.edit(new ComposerDraft("a+b", "", []));

    expect([kept, drafts.open("a+b", view).take().attachments, localStorage.getItem(key)]).toEqual([["Look at this", true, null], [], "{}"]);
  });

  it("says once after a reload which files are gone, and keeps the text", () => {
    const file = new PickedAttachment(new File(["a"], "plan.txt"));
    new KeptComposerDraftService().open("a+b", view).edit(new ComposerDraft("a+b", "Look at this", [file]));
    const reloaded = new KeptComposerDraftService();
    const draft = reloaded.open("a+b", view);
    const shown = [draft.take().text, draft.take().attachments, draft.takeMissing()];

    expect([shown, reloaded.open("a+b", view).takeMissing(), JSON.parse(localStorage.getItem(key) ?? "null")])
      .toEqual([["Look at this", [], ["plan.txt"]], null, { "a+b": "Look at this" }]);
  });

  it("skips a stored draft without a text or a list of files, and a file without a name", () => {
    localStorage.setItem(key, JSON.stringify({ a: { files: ["x"] }, b: { text: "Kept" }, c: { text: "Kept", files: "x" }, d: { text: "Kept", files: [1, "plan.txt"] } }));
    const drafts = new KeptComposerDraftService();

    expect([["a", "b", "c", "d"].map(t => textOf(drafts, t)), drafts.open("d", view).takeMissing()]).toEqual([["", "", "", "Kept"], ["plan.txt"]]);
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
