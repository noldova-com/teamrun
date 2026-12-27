/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IComposerDraft } from "../../../src/app/interfaces/i-composer-draft";
import type { IDraftView } from "../../../src/app/interfaces/i-draft-view";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { KeptComposerDraftService } from "../../../src/app/services/kept-composer-draft.service";
import { Resources } from "../../../src/resources";
import { Required } from "../../fixtures/required.fixture";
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

  describe("what an earlier version kept by a group's recipients", () => {
    const own = "organization:o1:department:d1";
    const everyone = "organization:o1:everyone:null";
    const leftOf = (drafts: KeptComposerDraftService): unknown[] => drafts.leftOf("o1").map(t => [t.key, t.teammateIds, t.text]);
    const stored = (): unknown => JSON.parse(localStorage.getItem(key) ?? "null");

    it("moves to the group with the same recipients in one write, and stays when no group has them", () => {
      localStorage.setItem(key, JSON.stringify({ "organization:o1:t1,t2": "Old", "organization:o1:t3": "Older", "organization:o1:t8,t9": "Nobody's",
        "organization:o1:": "To none", "organization:o2:t1": "Elsewhere", [own]: "New", [everyone]: "Newer" }));
      const drafts = new KeptComposerDraftService();
      const shown = drafts.open(own, view);
      const write = vi.spyOn(Storage.prototype, "setItem");

      drafts.takeOver("o1", new Map([["organization:o1:t1,t2", own], ["organization:o1:t3", everyone], ["organization:o1:t4", own]]));

      const kept = { "organization:o1:t8,t9": "Nobody's", "organization:o1:": "To none", "organization:o2:t1": "Elsewhere",
        [own]: "Old\n\nNew", [everyone]: "Older\n\nNewer" };
      const writes: unknown[] = write.mock.calls.map(t => JSON.parse(t[1]));
      expect([shown.take().text, shows, writes, stored(), leftOf(drafts), drafts.leftOf("o2")]).toEqual(["Old\n\nNew", 1, [kept], kept,
        [["organization:o1:t8,t9", ["t8", "t9"], "Nobody's"], ["organization:o1:", [], "To none"]], []]);
    });

    it("stays as it is when the move can't be written, and moves the next time", () => {
      const before = { "organization:o1:t1,t2": "Old", "organization:o1:t9": "Nobody's", [own]: "New" };
      localStorage.setItem(key, JSON.stringify(before));
      const drafts = new KeptComposerDraftService();
      const keys = new Map([["organization:o1:t1,t2", own]]);
      const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("The storage is full.");
      });

      drafts.takeOver("o1", keys);
      const failed = [stored(), leftOf(drafts).length, textOf(drafts, own)];
      write.mockRestore();
      drafts.takeOver("o1", keys);

      expect([failed, stored(), leftOf(drafts)]).toEqual([[before, 2, "New"], { "organization:o1:t9": "Nobody's", [own]: "Old\n\nNew" },
        [["organization:o1:t9", ["t9"], "Nobody's"]]]);
    });

    it("goes above what is in the box only when asked to, and stays when that can't be written", () => {
      const before = { "organization:o1:t9": "Nobody's", [own]: "New" };
      localStorage.setItem(key, JSON.stringify(before));
      const drafts = new KeptComposerDraftService();
      const shown = drafts.open(own, view);
      drafts.takeOver("o1", new Map());
      const [left] = drafts.leftOf("o1");
      const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("The storage is full.");
      });

      const failed = [drafts.putInBox("o1", Required.of(left), own), shown.take().text, stored(), leftOf(drafts).length];
      write.mockRestore();
      const isPut = drafts.putInBox("o1", Required.of(left), own);

      expect([failed, isPut, shown.take().text, stored(), leftOf(drafts)])
        .toEqual([[false, "New", before, 1], true, "Nobody's\n\nNew", { [own]: "Nobody's\n\nNew" }, []]);
    });

    it.each([
      { name: "put in the box", from: "organization:o1:t9", move: (t: KeptComposerDraftService): unknown =>
        t.putInBox("o1", Required.of(t.leftOf("o1")[0]), own) },
      { name: "moved to its group", from: "organization:o1:t1,t2", move: (t: KeptComposerDraftService): unknown =>
        t.takeOver("o1", new Map([["organization:o1:t1,t2", own]])) }
    ])("goes above what was written since the storage was full, never in place of it, when it is $name", ({ from, move }) => {
      const before = { [from]: "Old", [own]: "New" };
      localStorage.setItem(key, JSON.stringify(before));
      const drafts = new KeptComposerDraftService();
      const shown = drafts.open(own, view);
      drafts.takeOver("o1", new Map());
      const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("The storage is full.");
      });
      shown.edit(new ComposerDraft(own, "New, and longer", []));
      move(drafts);
      const failed = [shown.take().text, stored(), leftOf(drafts).length];
      write.mockRestore();

      move(drafts);

      expect([failed, shown.take().text, stored(), leftOf(drafts)])
        .toEqual([["New, and longer", before, 1], "Old\n\nNew, and longer", { [own]: "Old\n\nNew, and longer" }, []]);
    });

    it("leaves nothing behind when it holds no text", () => {
      localStorage.setItem(key, JSON.stringify({ "organization:o1:t9": "" }));
      const drafts = new KeptComposerDraftService();
      drafts.takeOver("o1", new Map());

      expect([drafts.putInBox("o1", Required.of(drafts.leftOf("o1")[0]), own), textOf(drafts, own), stored()]).toEqual([true, "", {}]);
    });

    it("goes below a message being sent from the same box, which the storage keeps too", () => {
      localStorage.setItem(key, JSON.stringify({ "organization:o1:t9": "Nobody's" }));
      const drafts = new KeptComposerDraftService();
      drafts.takeOver("o1", new Map());
      const sent = drafts.open(own, view);
      sent.edit(new ComposerDraft(own, "Sent", []));
      sent.startSending();

      drafts.putInBox("o1", Required.of(drafts.leftOf("o1")[0]), own);

      expect([textOf(drafts, own), stored()]).toEqual(["Nobody's", { [own]: "Sent\n\nNobody's" }]);
    });
  });

  it("writes nothing when an organization has nothing from an earlier version", () => {
    localStorage.setItem(key, JSON.stringify({ "a+b": "Kept", "organization:o2:t1": "Elsewhere" }));
    const write = vi.spyOn(Storage.prototype, "setItem");

    new KeptComposerDraftService().takeOver("o1", new Map());

    expect(write).not.toHaveBeenCalled();
  });

  describe("while a message is being sent", () => {
    const stored = (): unknown => JSON.parse(localStorage.getItem(key) ?? "null");
    const sending = (drafts: KeptComposerDraftService, text: string, files: readonly PickedAttachment[] = []): IComposerDraft => {
      const draft = drafts.open("a+b", view);
      draft.edit(new ComposerDraft("a+b", text, files));
      draft.startSending();
      return draft;
    };

    it("opens an empty draft beside it, keeps both in the storage, and only what was written meanwhile once it's sent", () => {
      const drafts = new KeptComposerDraftService();
      const plan = new PickedAttachment(new File(["a"], "plan.txt"));
      const notes = new PickedAttachment(new File(["b"], "notes.txt"));
      const sent = sending(drafts, "Sent", [plan]);
      const other = drafts.open("c", view);
      other.edit(new ComposerDraft("c", "Other", []));
      sent.release();
      const next = drafts.open("a+b", view);
      const opened = [next.take().text, next.take().attachments, next.takeMissing()];
      next.edit(new ComposerDraft("a+b", "Next", [notes]));
      const during = stored();
      next.release();
      const again = drafts.open("a+b", view).take();

      sent.endSending(true);

      expect([opened, during, again.text, again.attachments, stored(), textOf(drafts, "a+b"), other.take().text]).toEqual([["", [], null],
        { "a+b": { text: "Sent\n\nNext", files: ["plan.txt", "notes.txt"] }, c: "Other" }, "Next", [notes],
        { "a+b": { text: "Next", files: ["notes.txt"] }, c: "Other" }, "Next", "Other"]);
    });

    it("puts it back above what was written meanwhile when it couldn't be sent, in the box that is open and in the storage", () => {
      const drafts = new KeptComposerDraftService();
      const sent = sending(drafts, "Sent");
      sent.release();
      const next = drafts.open("a+b", view);
      next.edit(new ComposerDraft("a+b", "Next", []));

      sent.endSending(false);

      expect([next.take().text, shows, stored()]).toEqual(["Sent\n\nNext", 1, { "a+b": "Sent\n\nNext" }]);
    });

    it("leaves the box as it is when it couldn't be sent and the person stayed, and empties it once it is sent", () => {
      const drafts = new KeptComposerDraftService();
      const draft = sending(drafts, "Sent");
      draft.endSending(false);
      const refused = [draft.take().text, shows, stored()];
      draft.startSending();
      draft.edit(new ComposerDraft("a+b", "Sent!", []));
      const edited = stored();

      draft.endSending(true);

      expect([refused, edited, draft.take().text, stored()]).toEqual([["Sent", 0, { "a+b": "Sent" }], { "a+b": "Sent!" }, "", {}]);
    });

    it("keeps two messages apart, whichever ends first", () => {
      const drafts = new KeptComposerDraftService();
      const first = sending(drafts, "First");
      first.release();
      const second = sending(drafts, "Second");
      const both = stored();

      first.endSending(false);
      const refused = [second.take().text, stored()];
      second.endSending(true);

      expect([both, refused, second.take().text, stored()])
        .toEqual([{ "a+b": "First\n\nSecond" }, ["Second", { "a+b": "Second\n\nFirst" }], "First", { "a+b": "First" }]);
    });

    it.each([{ name: "first", isFirstEarlier: true }, { name: "second", isFirstEarlier: false }])(
      "puts two messages that couldn't be sent back in the order they were sent when the $name one ends first", ({ isFirstEarlier }) => {
        const drafts = new KeptComposerDraftService();
        const files = ["plan.txt", "notes.txt"].map(t => new PickedAttachment(new File(["a"], t)));
        const both = [sending(drafts, "First", files.slice(0, 1)), sending(drafts, "Second", files.slice(1))];
        both.forEach(t => t.release());
        const next = drafts.open("a+b", view);
        next.edit(new ComposerDraft("a+b", "Next", []));

        for (const draft of isFirstEarlier ? both : both.toReversed())
          draft.endSending(false);

        expect([next.take().text, next.take().attachments, stored()])
          .toEqual(["First\n\nSecond\n\nNext", files, { "a+b": { text: "First\n\nSecond\n\nNext", files: ["plan.txt", "notes.txt"] } }]);
      });

    it("puts a message that couldn't be sent above the box when the person changed what came back before it", () => {
      const drafts = new KeptComposerDraftService();
      const [first, second] = [sending(drafts, "First"), sending(drafts, "Second")];
      const next = drafts.open("a+b", view);

      first.endSending(false);
      next.edit(new ComposerDraft("a+b", "First, changed", []));
      second.endSending(false);

      expect(next.take().text).toBe("Second\n\nFirst, changed");
    });

    it("ends a draft that sends nothing without a change", () => {
      const drafts = new KeptComposerDraftService();
      const draft = drafts.open("a+b", view);
      draft.edit(new ComposerDraft("a+b", "Kept", []));

      draft.endSending(true);

      expect([draft.take().text, stored()]).toEqual(["Kept", { "a+b": "Kept" }]);
    });
  });

  it("remembers whom a message reached until its text is gone", () => {
    const drafts = new KeptComposerDraftService();
    keep(drafts, "a+b", "Status?");
    drafts.reachedBy("a+b", "Status?", ["f1"]).add("alice");
    const reached = [drafts.reachedBy("a+b", "Status?", ["f1"]), drafts.reachedBy("a+b", "Status?", []), drafts.reachedBy("c", "Status?", ["f1"])]
      .map(t => [...t]);

    keep(drafts, "a+b", "");

    expect([reached, [...drafts.reachedBy("a+b", "Status?", ["f1"])]]).toEqual([[["alice"], [], []], []]);
  });

  it("names whom a message missed with that message, says whether the box holds exactly it, and forgets them once the box is empty", () => {
    const drafts = new KeptComposerDraftService();
    const plan = new PickedAttachment(new File(["a"], "plan.txt"));
    const draft = drafts.open("a+b", view);
    const missedWith = (text: string, files: readonly PickedAttachment[] = []): unknown => {
      draft.edit(new ComposerDraft("a+b", text, files));
      const missed = drafts.missedOf("a+b");
      return Object.isNull(missed) ? null : [missed.teammateIds, missed.isInBox];
    };
    const before = missedWith("First");
    drafts.miss("a+b", "First", [], ["bob"]);
    drafts.miss("a+b", "Second", [plan.key], ["alice", "bob"]);
    const each = [missedWith("First\n"), missedWith("Second", [plan]), missedWith("Second"), missedWith("First and more")];
    draft.startSending();
    const during = drafts.missedOf("a+b");
    draft.endSending(false);
    drafts.miss("a+b", "Second", [plan.key], []);
    const settled = [missedWith("Second", [plan]), missedWith("First")];
    drafts.miss("a+b", "First", [], []);
    const none = missedWith("First");
    drafts.miss("a+b", "First", [], ["bob"]);
    missedWith("");

    expect([before, each, during, settled, none, missedWith("First")]).toEqual([null,
      [[["bob"], true], [["alice", "bob"], true], [["bob", "alice"], false], [["bob", "alice"], false]], null,
      [[["bob"], false], [["bob"], true]], null, null]);
  });

  it("shares one state of an organization's sends between its panels", () => {
    const drafts = new KeptComposerDraftService();

    expect([drafts.groupSendsOf("o1") === drafts.groupSendsOf("o1"), drafts.groupSendsOf("o1") === drafts.groupSendsOf("o2")]).toEqual([true, false]);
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

  it("goes on with what was written last when the storage refuses a change, and keeps that once it can", () => {
    const drafts = new KeptComposerDraftService();
    keep(drafts, "c", "Earlier");
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });

    expect(() => keep(drafts, "c", "Later")).not.toThrow();
    const later = textOf(drafts, "c");
    expect(() => keep(drafts, "c", "")).not.toThrow();
    const emptied = textOf(drafts, "c");
    write.mockRestore();
    keep(drafts, "c", "Last");

    expect([later, emptied, textOf(drafts, "c"), JSON.parse(localStorage.getItem(key) ?? "null")]).toEqual(["Later", "", "Last", { c: "Last" }]);
  });
});
