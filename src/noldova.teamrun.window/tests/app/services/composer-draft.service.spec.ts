/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { AttachmentInput, DraftSaveParams, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../../../src/app/exceptions/draft-unreadable.exception";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { Resources } from "../../../src/resources";
import { DraftBox } from "../../fixtures/draft-box.fixture";
import { DraftCase } from "../../fixtures/draft-case.fixture";
import { EditWatch } from "../../fixtures/edit-watch.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { StoredDrafts } from "../../fixtures/stored-drafts.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ComposerDraftService", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let stored: StoredDrafts;
  let clock: FakeClock;

  const provide = (interval: number = Resources.draftSaveInterval): ComposerDraftService => {
    TestBed.configureTestingModule({ providers: [ComposerDraftService.provider, { provide: WindowPartTokens.context, useValue: context },
      { provide: ChatStoreService, useValue: store }, { provide: ClockService, useValue: clock }, { provide: ComposerDraftService.interval, useValue: interval }] });
    return TestBed.inject(ComposerDraftService);
  };

  const refusal = (...reasons: readonly string[]): string => Resources.formatDraftsNotSaved([Resources.untitledConversation], reasons);

  beforeEach(() => {
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    stored = new StoredDrafts(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
  });

  afterEach(() => {
    store.dispose();
  });

  it("gives every composer of a window one service, which gives the window one save step", () => {
    const steps = context.saves.size;
    const first = provide();
    TestBed.resetTestingModule();

    expect([provide() === first, context.saves.size - steps]).toEqual([true, 1]);
  });

  it("waits half a second before a save by default, or the interval it is given", async () => {
    expect(TestBed.inject(ComposerDraftService.interval)).toBe(Resources.draftSaveInterval);
    TestBed.resetTestingModule();
    const box = new DraftBox(provide(2000));
    await box.opened;

    box.type("hello");
    clock.advance(1999);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);

    await Wait.until(() => expect(stored.textOf("c1")).toBe("hello"));
  });

  it("saves every chat's draft on the window's save step, and refuses the close while one of them can't be saved", async () => {
    const drafts = provide();
    const boxes = ["c1", "c2"].map(t => new DraftBox(drafts, t));
    await Promise.all(boxes.map(t => t.opened));
    for (const box of boxes)
      box.type("hello");
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);

    stored.refusesSaves = false;
    await Promise.all([...context.saves].map(t => t()));

    expect([stored.textOf("c1"), stored.textOf("c2"), context.count(MethodName.DraftSave)]).toEqual(["hello", "hello", 4]);
  });

  it("names the chats whose drafts aren't saved as the window closes, Untitled where it knows no title, and no chat that is saved", async () => {
    await store.initialize();
    const drafts = provide();
    const boxes = ["c1", "c2", "c3"].map(t => new DraftBox(drafts, t));
    await Promise.all(boxes.map(t => t.opened));
    for (const box of boxes)
      box.type("hello");
    context.answer(MethodName.DraftSave, t => {
      const params = DraftSaveParams.fromJson(t);
      if (params.chatId === "c3")
        return SampleData.savedDraft(params, 1).toJson();
      throw new RuntimeRequestException(FailureCode.Internal, "disk full");
    });

    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsNotSaved([SampleData.conversation.title, Resources.untitledConversation], ["disk full"]));
  });

  it("refuses the close at once while a typed chat's draft is still read, keeps what was typed, and saves it at the next close", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillLoading));
    expect([box.text, stored.textOf("c1")]).toEqual(["typed", "old"]);

    read.resolve(null);
    await Wait.until(() => expect(box.text).toBe("old\n\ntyped"));
    await drafts.save();
    expect([box.text, stored.textOf("c1"), clock.remaining]).toEqual(["old\n\ntyped", "old\n\ntyped", []]);
  });

  it("refuses the close at once while a chat's draft is still read and a waiting message's edit is open in it, and keeps the edit's words", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = provide();
    const box = new DraftBox(drafts);
    box.edited = "changed";

    await expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillLoading));
    read.resolve(null);
    await Wait.until(() => expect(box.text).toBe("old\n\nchanged"));
    await drafts.save();

    expect([box.edited, stored.textOf("c1")]).toEqual([null, "old\n\nchanged"]);
  });

  it("keeps what was typed after a failed read when the save after the next read fails too, and joins it to the stored draft once", async () => {
    stored.store("c1", "old");
    stored.refusesReads = true;
    const drafts = provide();
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow(DraftUnreadableException);
    box.type("typed");
    stored.refusesReads = false;
    stored.refusesSaves = true;

    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    stored.refusesSaves = false;
    await drafts.save();

    expect(stored.textOf("c1")).toBe("old\n\ntyped");
  });

  it("waits at closing for a discard under way when the text came back meanwhile, and saves that text once the discard is done", async () => {
    stored.store("c1", "A");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    const discard = stored.holdDiscard();
    box.type("");
    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.count(MethodName.DraftDiscard)).toBe(1));
    box.type("A");

    const closing = drafts.save();
    discard.resolve(null);
    await closing;

    expect([stored.textOf("c1"), box.text]).toEqual(["A", "A"]);
  });

  it("saves the text that came back when the discard under way was done and only its answer got lost", async () => {
    stored.store("c1", "A");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesDiscards = true;
    const discard = stored.holdDiscard();
    box.type("");
    await Wait.until(() => expect(context.count(MethodName.DraftDiscard)).toBe(1));
    box.type("A");

    const closing = drafts.save();
    discard.resolve(null);
    await closing;

    expect([stored.textOf("c1"), box.text]).toEqual(["A", "A"]);
  });

  it("saves the text that came back after a discard whose answer got lost though the next save fails first", async () => {
    stored.store("c1", "A");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesDiscards = true;
    box.type("");
    await box.draft.flush();
    stored.refusesSaves = true;
    box.type("A");
    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    stored.refusesSaves = false;

    await drafts.save();

    expect([stored.textOf("c1"), box.text]).toEqual(["A", "A"]);
  });

  it("keeps the text that came back below another window's newer text after a discard whose answer got lost", async () => {
    stored.store("c1", "A");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesDiscards = true;
    box.type("");
    await box.draft.flush();
    stored.store("c1", "theirs");
    box.type("A");

    await drafts.save();

    expect([stored.textOf("c1"), box.text]).toEqual(["theirs\n\nA", "theirs\n\nA"]);
  });

  it.each([new DraftCase("the text saved before it", "A"), new DraftCase("nothing", null)])("stores $when when the box went back to that after a save that was stored and only its answer got lost", async ({ kept }) => {
    if (!Object.isNull(kept))
      stored.store("c1", kept);
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesSaves = true;
    box.type("B");
    await box.draft.flush();
    stored.losesSaves = false;
    box.type(kept ?? "");

    await drafts.save();

    expect(stored.textOf("c1")).toBe(kept);
  });

  it("keeps its own file and sends none of another window's when a save whose answer was lost matches that window's draft only in its empty text", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesSaves = true;
    box.type("", [new PickedAttachment(new File(["mine"], "mine.txt", { type: "text/plain" }))]);
    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
    stored.losesSaves = false;
    stored.store("c1", "", [new AttachmentInput("theirs.txt", "text/plain", btoa("theirs"), null)]);

    await drafts.save();

    expect([stored.filesOf("c1"), stored.contentsOf("c1")]).toEqual([["theirs.txt", "mine.txt"], ["theirs", "mine"]]);
  });

  it("sends its own file and not another window's of the same name, type and size when a save whose answer was lost meets that window's draft", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesSaves = true;
    box.type("", [new PickedAttachment(new File(["mine"], "image.png", { type: "image/png" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    stored.store("c1", "", [new AttachmentInput("image.png", "image/png", btoa("ours"), null)]);

    await drafts.save();

    const sent = await Promise.all(box.attachments.map(t => t.toInput(() => Promise.resolve("g1"))));
    expect([sent.map(t => stored.contentAt(t.path)), stored.contentsOf("c1")]).toEqual([["ours", "mine"], ["ours", "mine"]]);
  });

  it("keeps the text once and both files when the stored file of a save whose answer was lost can't be read to compare", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesSaves = true;
    box.type("mine", [new PickedAttachment(new File(["a"], "notes.txt", { type: "text/plain" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    context.fail(MethodName.AttachmentRead, "too large");
    box.type("mine, next");

    await drafts.save();

    expect([box.text, stored.textOf("c1"), stored.contentsOf("c1")]).toEqual(["mine, next", "mine, next", ["a", "a"]]);
  });

  it("keeps a file removed that was removed after a save with it was stored and only its answer got lost", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.losesSaves = true;
    box.type("mine", [new PickedAttachment(new File(["a"], "a.txt", { type: "text/plain" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    stored.store("c1", "mine", [new AttachmentInput("a.txt", "text/plain", btoa("a"), null), new AttachmentInput("theirs.txt", "text/plain", btoa("theirs"), null)]);
    box.type("mine, next", []);

    await drafts.save();

    expect([stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["mine, next", ["theirs.txt"]]);
  });

  it("keeps a saved file removed in the box removed when a save is refused because another window saved only new text", async () => {
    const files = ["a.txt", "b.txt"].map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`));
    stored.store("c1", "text", files);
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.store("c1", "text, more", files);
    box.type(box.text, box.attachments.slice(1));

    await drafts.save();

    expect([stored.textOf("c1"), stored.filesOf("c1"), box.attachments.map(t => t.name)]).toEqual(["text, more", ["b.txt"], ["b.txt"]]);
  });

  it("lets the window close while a chat's draft is read when nothing is typed in it", async () => {
    stored.holdRead();
    const drafts = provide();
    new DraftBox(drafts);
    const closing = drafts.save();

    clock.advance(Resources.draftCloseTimeout);

    await expect(closing).resolves.toBeUndefined();
  });

  it("refuses the close before Noldova Desktop stops waiting for a save that is slow, and lets it close once that save is done", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("typed");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillSaving));

    clock.advance(Resources.draftCloseTimeout);
    await refused;
    save.resolve(null);
    await drafts.save();

    expect([stored.textOf("c1"), context.count(MethodName.DraftSave)]).toEqual(["typed", 1]);
  });

  it("refuses the close while a closed tab's text isn't saved, also when the close begins during the save that then fails, until a save stores it", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("typed");
    const save = stored.holdSave();
    box.draft.release();
    await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
    const closings = [drafts.save(), drafts.save()].map(t => expect(t).rejects.toThrow(refusal("disk full")));

    stored.refusesSaves = true;
    save.resolve(null);
    await Promise.all(closings);
    const unsaved = [drafts.count, stored.textOf("c1")];
    stored.refusesSaves = false;
    await drafts.save();

    expect([unsaved, drafts.count, stored.textOf("c1")]).toEqual([[1, null], 0, "typed"]);
  });

  it("keeps every file of a draft two windows' files take over the limit in a tab still open, and saves it once a file is removed", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    const theirs = Array.from({ length: ProtocolResources.maximumAttachments }, (_, i) => `theirs-${i}.txt`);
    stored.store("c1", "theirs", theirs.map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`)));
    box.type("mine", [new PickedAttachment(new File(["a"], "mine.txt", { type: "text/plain" }))]);

    await expect(drafts.save()).rejects.toThrow(refusal(Resources.attachmentLimitExceeded));
    await Wait.until(() => expect(box.attachments.map(t => t.name)).toEqual([...theirs, "mine.txt"]));
    box.type(box.text, box.attachments.slice(1));
    await drafts.save();

    expect([box.text, stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["theirs\n\nmine", "theirs\n\nmine", [...theirs.slice(1), "mine.txt"]]);
  });

  it("keeps every file of a draft two windows' files take over the limit, says why it isn't saved, and refuses the close until files are removed", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    const theirs = Array.from({ length: ProtocolResources.maximumAttachments }, (_, i) => `theirs-${i}.txt`);
    stored.store("c1", "theirs", theirs.map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`)));
    box.type("mine", [new PickedAttachment(new File(["a"], "mine.txt", { type: "text/plain" }))]);
    box.draft.release();

    await expect(drafts.save()).rejects.toThrow(refusal(Resources.attachmentLimitExceeded));
    const said = context.noticeText();
    const reopened = new DraftBox(drafts);
    await reopened.opened;
    const held = [reopened.text, reopened.attachments.map(t => t.name)];
    const before = stored.filesOf("c1");
    reopened.type(reopened.text, reopened.attachments.slice(1));
    await drafts.save();

    expect([said, held, before]).toEqual([null, ["theirs\n\nmine", [...theirs, "mine.txt"]], theirs]);
    expect([stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["theirs\n\nmine", [...theirs.slice(1), "mine.txt"]]);
  });

  it("saves a waiting message's changed words below the unsent message at closing and lets the window close, and names them in the one error when that save fails", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("draft");
    box.edited = "first, changed";

    await drafts.save();
    const saved = [box.edited, box.text, stored.textOf("c1")];
    box.edited = "second, changed";
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    const kept = box.text;
    await drafts.save();

    expect([saved, kept]).toEqual([[null, "draft\n\nfirst, changed", "draft\n\nfirst, changed"], "draft\n\nfirst, changed\n\nsecond, changed"]);
  });

  it("refuses the close once when a save fails, with the reason in that one error, then tries again and lets the window close, and starts over once more is typed", async () => {
    stored.store("c1", "old");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("old and new");
    stored.refusesSaves = true;

    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    const tries = context.count(MethodName.DraftSave);
    await drafts.save();
    const again = context.count(MethodName.DraftSave) - tries;
    box.type("old and newer");
    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    await drafts.save();

    expect([tries, again, context.noticeText(), box.text, stored.textOf("c1")]).toEqual([1, 1, null, "old and newer", "old"]);
  });

  it("adds a waiting message's edit to its chat's draft once when its save fails after its tab left, also during a close, and nothing when it is saved or its tab stays", async () => {
    const drafts = provide();
    const edits = new EditWatch(drafts);
    edits.start("c1", true);
    edits.start("c2", true);
    edits.start("c3", false);

    const closing = drafts.save();
    edits.answer("c1", false);
    edits.answer("c2", true);
    edits.answer("c3", false);
    await closing;

    expect([["c1", "c2", "c3"].map(t => stored.textOf(t)), context.count(MethodName.DraftSave), drafts.count]).toEqual([["changed", null, null], 1, 0]);
  });

  it("waits a second for a waiting message's edit that is being saved, then refuses the close once and lets the next one close", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    new EditWatch(drafts).start("c1", true);
    const refused = expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillSaving));

    clock.advance(Resources.draftCloseTimeout);
    await refused;
    const closing = drafts.save();
    clock.advance(Resources.draftCloseTimeout);

    await expect(closing).resolves.toBeUndefined();
  });

  it("takes the notice of a save that failed while typing away when the close says the same", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    stored.refusesSaves = true;
    box.type("typed");
    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.noticeText()).toBe(Resources.formatDraftNotSaved("disk full")));

    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));

    await Wait.until(() => expect(context.shownNotices()).toEqual([]));
  });

  it("says nothing more when a save fails after the close was refused for waiting on it", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("typed");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillSaving));
    clock.advance(Resources.draftCloseTimeout);
    await refused;

    stored.refusesSaves = true;
    save.resolve(null);
    await box.draft.flush();

    expect([context.noticeText(), box.text]).toEqual([null, "typed"]);
  });

  it("refuses the second close too when more is typed while it waits for a save", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("typed");
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(refusal("disk full"));
    const save = stored.holdSave();
    const closing = expect(drafts.save()).rejects.toThrow(refusal("disk full"));

    box.type("typed more");
    save.resolve(null);
    await closing;
    await drafts.save();

    expect(box.text).toBe("typed more");
  });

  it("lets the window close the second time though another window's draft was merged into the unsaved text meanwhile", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("mine");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillSaving));
    clock.advance(Resources.draftCloseTimeout);
    await refused;
    stored.store("c1", "theirs");
    const next = stored.holdSave();
    save.resolve(null);
    await Wait.until(() => expect(box.text).toBe("theirs\n\nmine"));
    stored.refusesSaves = true;
    next.resolve(null);

    await drafts.save();

    expect([box.text, stored.textOf("c1"), context.noticeText()]).toEqual(["theirs\n\nmine", "theirs", null]);
  });

  it("lets the window close the second time though a save fails in an unexpected way, and logs that failure", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("typed");
    vi.spyOn(store, "saveDraft").mockRejectedValue(new Error("lost"));
    const log = vi.spyOn(context, "log").mockImplementation(() => undefined);

    await expect(drafts.save()).rejects.toThrow(refusal("Error: lost"));
    const before = log.mock.calls.length;
    await drafts.save();

    expect([before, log.mock.calls]).toEqual([0, [[Resources.formatClosedUnsaved("Error: lost")]]]);
  });

  it("lets the window close the second time though a chat's draft never loads, and keeps the stored draft", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(refusal(Resources.draftStillLoading));
    const closing = drafts.save();
    clock.advance(Resources.draftCloseTimeout);
    await closing;
    const kept = [box.text, stored.textOf("c1"), context.count(MethodName.DraftSave)];
    read.resolve(null);
    await box.opened;

    expect([kept, box.text]).toEqual([["typed", "old", 0], "old\n\ntyped"]);
  });

  it("keeps nothing of a chat no tab shows once its draft is saved", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("hello");
    expect(drafts.count).toBe(1);

    box.draft.release();

    await Wait.until(() => expect([drafts.count, stored.textOf("c1")]).toEqual([0, "hello"]));
  });
});
