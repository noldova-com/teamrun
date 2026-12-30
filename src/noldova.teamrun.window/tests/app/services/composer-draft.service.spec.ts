/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { FailureCode, KeptText } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { AttachmentInput, ChatIdParams, DraftSaveParams, ErrorCode, EventName, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../../../src/app/exceptions/draft-unreadable.exception";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptMessage } from "../../../src/app/models/kept-message";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { Resources } from "../../../src/resources";
import { DraftBox } from "../../fixtures/draft-box.fixture";
import { DraftCase } from "../../fixtures/draft-case.fixture";
import { DraftRequests } from "../../fixtures/draft-requests.fixture";
import { DraftServices } from "../../fixtures/draft-services.fixture";
import { DraftTexts } from "../../fixtures/draft-texts.fixture";
import { EditWatch } from "../../fixtures/edit-watch.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";
import { LinesCase } from "../../fixtures/lines-case.fixture";
import { StoredDrafts } from "../../fixtures/stored-drafts.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ComposerDraftService", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let stored: StoredDrafts;
  let clock: FakeClock;
  const kept = (chatId: string, text: string, revision: number = 0): KeptText => new KeptMessage(`${chatId} ${text}`, chatId, text, revision, null, []).toKept(chatId, false);
  const startAgain = (): ComposerDraftService =>
    ComposerDraftService.of(context, new ChatStoreService(context), new FakeClock(Date.parse(SampleData.timestamp)), Resources.draftSaveInterval);
  let services: DraftServices;

  beforeEach(() => {
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    stored = new StoredDrafts(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
    services = new DraftServices(context, store, clock);
  });

  afterEach(() => {
    store.dispose();
  });

  it("gives every composer of a window one service, which gives the window one save step", () => {
    const steps = context.saves.size;
    const first = services.provide();
    TestBed.resetTestingModule();

    expect([services.provide() === first, context.saves.size - steps]).toEqual([true, 1]);
  });

  it("waits half a second before a save by default, or the interval it is given", async () => {
    expect(TestBed.inject(ComposerDraftService.interval)).toBe(Resources.draftSaveInterval);
    TestBed.resetTestingModule();
    const box = new DraftBox(services.provide(2000));
    await box.opened;

    box.type("hello");
    clock.advance(1999);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);

    await Wait.until(() => expect(stored.textOf("c1")).toBe("hello"));
  });

  it("keeps what the person hadn't sent when the chat's tab closes, and gives it to the chat's next tab", async () => {
    await store.initialize();
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("not sent yet");

    context.documentClosedListeners.forEach(t => t("c1"));
    store.conversationOutOfView("c1");
    box.draft.release();

    expect((await DraftBox.openAsync(drafts)).text).toBe("not sent yet");
  });

  it("saves every chat's draft on the window's save step, and refuses the close while one of them can't be saved", async () => {
    const drafts = services.provide();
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
    const drafts = services.provide();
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
    const drafts = services.provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillLoading));
    expect([box.text, stored.textOf("c1")]).toEqual(["typed", "old"]);

    read.resolve(null);
    await Wait.until(() => expect(box.text).toBe("old\n\ntyped"));
    await drafts.save();
    expect([box.text, stored.textOf("c1"), clock.remaining]).toEqual(["old\n\ntyped", "old\n\ntyped", []]);
  });

  it("refuses the close at once while a chat's draft is still read and a waiting message's edit is open in it, and keeps the edit's words", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = services.provide();
    const box = new DraftBox(drafts);
    box.edited = "changed";

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillLoading));
    read.resolve(null);
    await Wait.until(() => expect(box.text).toBe("old\n\nchanged"));
    await drafts.save();

    expect([box.edited, stored.textOf("c1")]).toEqual([null, "old\n\nchanged"]);
  });

  it("keeps what was typed after a failed read when the save after the next read fails too, and joins it to the stored draft once", async () => {
    stored.store("c1", "old");
    stored.refusesReads = true;
    const drafts = services.provide();
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow(DraftUnreadableException);
    box.type("typed");
    stored.refusesReads = false;
    stored.refusesSaves = true;

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    stored.refusesSaves = false;
    await drafts.save();

    expect(stored.textOf("c1")).toBe("old\n\ntyped");
  });

  it("waits at closing for a discard under way when the text came back meanwhile, and saves that text once the discard is done", async () => {
    stored.store("c1", "A");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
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
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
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
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesDiscards = true;
    box.type("");
    await box.draft.flush();
    stored.refusesSaves = true;
    box.type("A");
    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    stored.refusesSaves = false;

    await drafts.save();

    expect([stored.textOf("c1"), box.text]).toEqual(["A", "A"]);
  });

  it("keeps the text that came back below another window's newer text after a discard whose answer got lost", async () => {
    stored.store("c1", "A");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesDiscards = true;
    box.type("");
    await box.draft.flush();
    stored.store("c1", "theirs");
    box.type("A");

    await drafts.save();

    expect([stored.textOf("c1"), box.text]).toEqual(["theirs\n\nA", "theirs\n\nA"]);
  });

  it.each([
    new LinesCase("repeat", "A\nB\nA", "A\nB"),
    new LinesCase("come in another order", "A\nB\nC", "C\nB\nA"),
    new LinesCase("are the same", "A\nB", "A\nB")
  ])("keeps every line of the text that came back below another window's draft whose lines $when after a discard whose answer got lost", async ({ mine, theirs }) => {
    stored.store("c1", mine);
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesDiscards = true;
    box.type("");
    await box.draft.flush();
    stored.store("c1", theirs);
    box.type(mine);

    await drafts.save();

    expect([stored.textOf("c1"), box.text]).toEqual(Array.from({ length: 2 }, () => `${theirs}\n\n${mine}`));
  });

  it("asks only about its last write however many failed, and saves the latest text and file once a save works again", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.refusesSaves = true;
    for (let count = 0; count < 40; count++) {
      box.type(`text ${count}`, [DraftTexts.picked(`${count}.txt`, String(count))]);
      await box.draft.flush();
    }
    stored.refusesSaves = false;

    await drafts.save();

    const writes = DraftRequests.saved(context).map(t => t.write?.id);
    expect(new Set(writes).size).toBe(41);
    expect(DraftRequests.read(context).map(t => t.unansweredId)).toEqual([null, ...writes.slice(0, -1)]);
    expect([stored.textOf("c1"), stored.filesOf("c1"), stored.contentsOf("c1")]).toEqual(["text 39", ["39.txt"], ["39"]]);
  });

  it("refuses a save that failed here and arrives while the next one is under way, and keeps the newer text", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.delaysWrites = true;
    box.type("mine");
    await box.draft.flush();
    stored.delaysWrites = false;
    box.type("next");
    const save = stored.holdSave();
    const closing = drafts.save();
    await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(2));

    expect(() => stored.arriveLate()).toThrow("The draft changed.");
    save.resolve(null);
    await closing;

    expect([stored.textOf("c1"), box.text]).toEqual(["next", "next"]);
  });

  it("refuses a discard that failed here and arrives once the text came back, so the stored text stays", async () => {
    stored.store("c1", "A");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.delaysWrites = true;
    box.type("");
    await box.draft.flush();
    stored.delaysWrites = false;
    box.type("A");
    await drafts.save();

    expect(() => stored.arriveLate()).toThrow("The draft changed.");

    expect([stored.textOf("c1"), context.count(MethodName.DraftSave)]).toEqual(["A", 0]);
  });

  it("shows another window's newer text when the discard of a cleared box is refused for it, and says nothing", async () => {
    stored.store("c1", "mine");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.store("c1", "mine\ntheirs");

    box.type("");
    await drafts.save();

    expect([box.text, stored.textOf("c1"), context.noticeText()]).toEqual(["theirs", "theirs", null]);
  });

  it("drops a chat Core answers is gone to a discard, and says nothing", async () => {
    await store.initialize();
    stored.store("c1", "mine");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    context.refuse(MethodName.DraftDiscard, ErrorCode.NotFound, "The chat was not found.", "c1");

    box.type("");
    await drafts.save();
    box.draft.release();

    await Wait.until(() => expect(drafts.count).toBe(0));
    expect([context.noticeText(), context.count(MethodName.DraftDiscard)]).toEqual([null, 1]);
  });

  it.each([new DraftCase("the text saved before it", "A"), new DraftCase("nothing", null)])("stores $when when the box went back to that after a save that was stored and only its answer got lost", async ({ kept }) => {
    if (!Object.isNull(kept))
      stored.store("c1", kept);
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesSaves = true;
    box.type("B");
    await box.draft.flush();
    stored.losesSaves = false;
    box.type(kept ?? "");

    await drafts.save();

    expect(stored.textOf("c1")).toBe(kept);
  });

  it("keeps its own file and sends none of another window's when a save whose answer was lost matches that window's draft only in its empty text", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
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
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesSaves = true;
    box.type("", [new PickedAttachment(new File(["mine"], "image.png", { type: "image/png" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    stored.store("c1", "", [new AttachmentInput("image.png", "image/png", btoa("ours"), null)]);

    await drafts.save();

    const sent = await Promise.all(box.attachments.map(t => t.toInput(() => Promise.resolve("g1"))));
    expect([sent.map(t => stored.contentAt(t.path)), stored.contentsOf("c1")]).toEqual([["ours", "mine"], ["ours", "mine"]]);
  });

  it("keeps the text and its new file once when a save with both was stored and only its answer got lost", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesSaves = true;
    box.type("mine", [new PickedAttachment(new File(["a"], "notes.txt", { type: "text/plain" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    box.type("mine, next");

    await drafts.save();

    expect([box.text, stored.textOf("c1"), stored.contentsOf("c1")]).toEqual(["mine, next", "mine, next", ["a"]]);
  });

  it("keeps a file removed that was removed after a save with it was stored and only its answer got lost", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.losesSaves = true;
    box.type("mine", [new PickedAttachment(new File(["a"], "a.txt", { type: "text/plain" }))]);
    await box.draft.flush();
    stored.losesSaves = false;
    stored.store("c1", "mine", [new AttachmentInput("a.txt", "text/plain", null, "D:/data/attachments/drafts/c1/a.txt"), new AttachmentInput("theirs.txt", "text/plain", btoa("theirs"), null)]);
    box.type("mine, next", []);

    await drafts.save();

    expect([stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["mine, next", ["theirs.txt"]]);
  });

  it("keeps a file another window removed out when it was saved and answered before a save whose answer was lost", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("mine", [new PickedAttachment(new File(["a"], "a.txt", { type: "text/plain" }))]);
    await box.draft.flush();
    stored.losesSaves = true;
    box.type("mine, next");
    await box.draft.flush();
    stored.losesSaves = false;
    stored.store("c1", "mine, next");

    await drafts.save();

    expect([box.text, box.attachments, stored.filesOf("c1")]).toEqual(["mine, next", [], []]);
  });

  it("keeps a saved file removed in the box removed when a save is refused because another window saved only new text", async () => {
    const files = ["a.txt", "b.txt"].map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`));
    stored.store("c1", "text", files);
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.store("c1", "text, more", files);
    box.type(box.text, box.attachments.slice(1));

    await drafts.save();

    expect([stored.textOf("c1"), stored.filesOf("c1"), box.attachments.map(t => t.name)]).toEqual(["text, more", ["b.txt"], ["b.txt"]]);
  });

  it("lets the window close while a chat's draft is read when nothing is typed in it", async () => {
    stored.holdRead();
    const drafts = services.provide();
    new DraftBox(drafts);
    const closing = drafts.save();

    clock.advance(Resources.draftCloseTimeout);

    await expect(closing).resolves.toBeUndefined();
  });

  it("refuses the close before Noldova Desktop stops waiting for a save that is slow, and lets it close once that save is done", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillSaving));

    clock.advance(Resources.draftCloseTimeout);
    await refused;
    save.resolve(null);
    await drafts.save();

    expect([stored.textOf("c1"), context.count(MethodName.DraftSave)]).toEqual(["typed", 1]);
  });

  it("waits on for a slow save once Noldova Desktop has read the text of every unsaved draft, and refuses the close while one isn't read", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    const other = await DraftBox.openAsync(drafts, "c2");
    box.type("typed");
    other.type("also typed");
    const saves = [stored.holdSave(), stored.holdSave()];
    const [first] = context.textReaders.values();
    const refused = expect(drafts.save()).rejects.toThrow(Resources.draftStillSaving);
    first?.();
    clock.advance(Resources.draftCloseTimeout);
    await refused;
    box.type("typed again");

    const closing = drafts.save();
    for (const read of context.textReaders.values())
      read();
    clock.advance(Resources.draftCloseTimeout);
    for (const save of saves)
      save.resolve(null);
    await closing;

    expect([stored.textOf("c1"), stored.textOf("c2")]).toEqual(["typed again", "also typed"]);
  });

  it("refuses the close while a closed tab's text isn't saved, also when the close begins during the save that then fails, until a save stores it", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    const save = stored.holdSave();
    box.draft.release();
    await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(1));
    const closings = [drafts.save(), drafts.save()].map(t => expect(t).rejects.toThrow(DraftServices.refusal("disk full")));

    stored.refusesSaves = true;
    save.resolve(null);
    await Promise.all(closings);
    const unsaved = [drafts.count, stored.textOf("c1")];
    stored.refusesSaves = false;
    await drafts.save();

    expect([unsaved, drafts.count, stored.textOf("c1")]).toEqual([[1, null], 0, "typed"]);
  });

  it("keeps every file of a draft two windows' files take over the limit in a tab still open, and saves it once a file is removed", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    const theirs = Array.from({ length: ProtocolResources.maximumAttachments }, (_, i) => `theirs-${i}.txt`);
    stored.store("c1", "theirs", theirs.map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`)));
    box.type("mine", [new PickedAttachment(new File(["a"], "mine.txt", { type: "text/plain" }))]);

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.attachmentLimitExceeded));
    await Wait.until(() => expect(box.attachments.map(t => t.name)).toEqual([...theirs, "mine.txt"]));
    box.type(box.text, box.attachments.slice(1));
    await drafts.save();

    expect([box.text, stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["theirs\n\nmine", "theirs\n\nmine", [...theirs.slice(1), "mine.txt"]]);
  });

  it("keeps every file of a draft two windows' files take over the limit, says why it isn't saved, and refuses the close until files are removed", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    const theirs = Array.from({ length: ProtocolResources.maximumAttachments }, (_, i) => `theirs-${i}.txt`);
    stored.store("c1", "theirs", theirs.map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`)));
    box.type("mine", [new PickedAttachment(new File(["a"], "mine.txt", { type: "text/plain" }))]);
    box.draft.release();

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.attachmentLimitExceeded));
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
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("draft");
    box.edited = "first, changed";

    await drafts.save();
    const saved = [box.edited, box.text, stored.textOf("c1")];
    box.edited = "second, changed";
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    const kept = box.text;
    await drafts.save();

    expect([saved, kept]).toEqual([[null, "draft\n\nfirst, changed", "draft\n\nfirst, changed"], "draft\n\nfirst, changed\n\nsecond, changed"]);
  });

  it("refuses the close once when a save fails, with the reason in that one error, then tries again and lets the window close, and starts over once more is typed", async () => {
    stored.store("c1", "old");
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("old and new");
    stored.refusesSaves = true;

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    const tries = context.count(MethodName.DraftSave);
    await drafts.save();
    const again = context.count(MethodName.DraftSave) - tries;
    box.type("old and newer");
    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    await drafts.save();

    expect([tries, again, context.noticeText(), box.text, stored.textOf("c1")]).toEqual([1, 1, null, "old and newer", "old"]);
  });

  it("adds a waiting message's edit to its chat's draft once when its save fails after its tab left, also during a close, and nothing when it is saved or its tab stays", async () => {
    const drafts = services.provide();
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
    const drafts = services.provide();
    await DraftBox.openAsync(drafts);
    new EditWatch(drafts).start("c1", true);
    const refused = expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillSaving));

    clock.advance(Resources.draftCloseTimeout);
    await refused;
    const closing = drafts.save();
    clock.advance(Resources.draftCloseTimeout);

    await expect(closing).resolves.toBeUndefined();
  });

  it("takes the notice of a save that failed while typing away when the close says the same", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    stored.refusesSaves = true;
    box.type("typed");
    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.noticeText()).toBe(Resources.formatDraftNotSaved("disk full")));

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));

    await Wait.until(() => expect(context.shownNotices()).toEqual([]));
  });

  it("says nothing more when a save fails after the close was refused for waiting on it", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillSaving));
    clock.advance(Resources.draftCloseTimeout);
    await refused;

    stored.refusesSaves = true;
    save.resolve(null);
    await box.draft.flush();

    expect([context.noticeText(), box.text]).toEqual([null, "typed"]);
  });

  it("refuses the second close too when more is typed while it waits for a save", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));
    const save = stored.holdSave();
    const closing = expect(drafts.save()).rejects.toThrow(DraftServices.refusal("disk full"));

    box.type("typed more");
    save.resolve(null);
    await closing;
    await drafts.save();

    expect(box.text).toBe("typed more");
  });

  it("lets the window close the second time though another window's draft was merged into the unsaved text meanwhile", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("mine");
    const save = stored.holdSave();
    const refused = expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillSaving));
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
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    vi.spyOn(store, "saveDraft").mockRejectedValue(new Error("lost"));
    const log = vi.spyOn(context, "log").mockImplementation(() => undefined);

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal("Error: lost"));
    const before = log.mock.calls.length;
    await drafts.save();

    expect([before, log.mock.calls]).toEqual([0, [[Resources.formatClosedUnsaved("Error: lost")]]]);
  });

  it("lets the window close the second time though a chat's draft never loads, and keeps the stored draft", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = services.provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(DraftServices.refusal(Resources.draftStillLoading));
    const closing = drafts.save();
    clock.advance(Resources.draftCloseTimeout);
    await closing;
    const kept = [box.text, stored.textOf("c1"), context.count(MethodName.DraftSave)];
    read.resolve(null);
    await box.opened;

    expect([kept, box.text]).toEqual([["typed", "old", 0], "old\n\ntyped"]);
  });

  it("keeps nothing of a chat no tab shows once its draft is saved", async () => {
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("hello");
    expect(drafts.count).toBe(1);

    box.draft.release();

    await Wait.until(() => expect([drafts.count, stored.textOf("c1")]).toEqual([0, "hello"]));
  });

  it("registers a waiting message's edit as unsaved while it is saved, and its words as the chat's draft until that is saved when the edit's save fails", async () => {
    const drafts = services.provide();
    const edits = new EditWatch(drafts);
    edits.start("c1", true);
    edits.start("c2", true);
    const saving = context.unsavedTexts.size;

    edits.answer("c1", false);
    edits.answer("c2", true);
    await Wait.until(() => expect(stored.textOf("c1")).toBe("changed"));
    await Wait.until(() => expect(context.unsavedTexts.size).toBe(0));

    expect([saving, context.unsavedTextCount]).toEqual([2, 3]);
  });

  it("hands Noldova Desktop each unsent message as it is now, with its chat's title and whether files belong to it, and nothing of an edit or of files alone", async () => {
    await store.initialize();
    const drafts = services.provide();
    const [first, second, files] = await Promise.all(["c1", "c2", "c3"].map(t => DraftBox.openAsync(drafts, t)));
    first?.type("he");
    first?.type("hello");
    second?.type("with a file", [DraftTexts.picked()]);
    files?.type("", [DraftTexts.picked()]);
    drafts.watchEdit(new ComposerDraft("c4", "an edit", []), new Promise<boolean>(() => undefined), () => false);

    const handed = [...context.textReaders.values()].map(t => t());
    expect([handed.map(t => [KeptMessage.from(t).conversationId, t.name, KeptMessage.from(t).text, t.hasFiles]), new Set(handed.map(t => t.key)).size, context.unsavedTexts.size]).toEqual([[
      ["c1", `Your unsent message in “${SampleData.conversation.title}”`, "hello", false],
      ["c2", "Your unsent message in “Untitled”", "with a file", true]
    ], 2, 4]);
  });

  it("puts the messages kept on the device back into their chats once, beside what the chat holds, and removes them from the device once they are saved", async () => {
    stored.store("c1", "Hello wor");
    stored.store("c2", "newer text\nthe kept words");
    stored.store("c3", "stored");
    stored.store("c5", "a small red car");
    context.keptTexts = [kept("c1", "Hello world", 1), kept("c2", "the kept words"), kept("c3", "kept"), kept("c4", "first"), kept("c4", "second"), kept("c4", "first"),
      kept("c5", "a red car", 1)];
    const held = stored.holdSave();
    const box = await DraftBox.openAsync(services.provide());
    const emptied = (): readonly string[] => [...new Set(context.forgottenTexts.map(t => t.slice(0, 2)))].sort();
    await Wait.until(() => expect(emptied()).toHaveLength(4));

    held.resolve(null);
    await Wait.until(() => expect(emptied()).toHaveLength(5));

    expect(["c1", "c2", "c3", "c4", "c5"].map(t => stored.textOf(t)))
      .toEqual(["Hello world", "newer text\nthe kept words", "stored\n\nkept", "first\n\nsecond", "a red car"]);
    expect([box.text, new Set(context.forgottenTexts)]).toEqual(["Hello world", new Set(context.keptTexts.map(t => t.key))]);
  });

  it.each([
    ["Hello wor", "Hello world", "alone"], ["Hello wor", "Hello world", "before another text"], ["Hello wor", "Hello world", "after another text"],
    ["one line\nremoved", "one line", "alone"], ["one line\nremoved", "one line", "before another text"],
    ["one line\nremoved", "one line", "after another text"]
  ])("puts a message back once in another window after a save of %j that got no answer, when %j is kept %s", async (saved, typed, place) => {
    const box = await DraftBox.openAsync(services.provide());
    stored.losesSaves = true;
    box.type(saved);
    await box.draft.flush();
    stored.losesSaves = false;
    box.type(typed);
    const [handed] = [...context.textReaders.values()].map(t => t());
    const before = stored.textOf("c1");
    context.windowKey = "window-2";
    const own = Required.of(handed);
    const other = kept("c1", "other");
    context.keptTexts = place === "alone" ? [own] : place.startsWith("before") ? [own, other] : [other, own];
    const whole = place === "alone" ? typed : `${typed}\n\nother`;

    const opened = new DraftBox(startAgain());

    await Wait.until(() => expect(new Set(context.forgottenTexts)).toEqual(new Set(context.keptTexts.map(t => t.key))));
    expect([before, stored.textOf("c1"), opened.text]).toEqual([saved, whole, whole]);
  });

  it("hands over the flags an unsent message answers, and saves them with it once it is put back", async () => {
    const flags = SampleFlags.answered(SampleFlags.of("f1", "Which branch?"));
    const text = "> Which branch?\n\nFrom main.";
    const box = await DraftBox.openAsync(services.provide());
    box.draft.edit(new ComposerDraft("c1", text, [], flags));
    const [handed] = [...context.textReaders.values()].map(t => t());
    context = SampleData.createContext();
    stored = new StoredDrafts(context);
    context.keptTexts = [Required.of(handed)];

    const opened = new DraftBox(startAgain());

    await Wait.until(() => expect(stored.textOf("c1")).toBe(text));
    expect([opened.text, opened.draft.take().answeredFlags, stored.flagsOf("c1")]).toEqual([text, flags, flags]);
  });

  it("keeps a message on the device while its chat's draft can't be read, also when something typed meanwhile is cleared, and puts it back at the next read", async () => {
    stored.refusesReads = true;
    context.keptTexts = [kept("c1", "kept")];
    const drafts = services.provide();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow(DraftUnreadableException);
    box.type("more");
    box.type("");
    const early = [context.textReaders.size, context.forgottenTexts.length];

    stored.refusesReads = false;
    await DraftBox.openAsync(drafts);
    await drafts.save();

    expect([early, box.text, stored.textOf("c1"), context.forgottenTexts]).toEqual([[0, 0], "kept", "kept", ["c1 kept"]]);
  });

  it("hands over what is typed under a key of its own while the chat's draft can't be read, so the message kept before stays, and both come back", async () => {
    stored.refusesReads = true;
    context.keptTexts = [kept("c1", "kept")];
    const drafts = services.provide();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow(DraftUnreadableException);
    box.type("typed");
    const handed = [...context.textReaders.values()].map(t => t());
    context.keptTexts = [...context.keptTexts, ...handed];
    stored.refusesReads = false;

    startAgain();
    await Wait.until(() => expect(context.forgottenTexts).toHaveLength(2));

    expect([handed.map(t => KeptMessage.from(t).text), stored.textOf("c1"), new Set(context.forgottenTexts)])
      .toEqual([["typed"], "kept\n\ntyped", new Set(context.keptTexts.map(t => t.key))]);
    expect(context.keptTexts).toHaveLength(2);
  });

  it("neither replaces nor forgets a kept message that it hasn't read yet when something typed meanwhile is handed over and saved", async () => {
    context.keptTexts = [kept("c1", "kept")];
    let finish: (value: null) => void = () => undefined;
    context.keptTextsReading = new Promise<null>(resolve => finish = resolve);
    const drafts = services.provide();
    const box = await DraftBox.openAsync(drafts);
    box.type("typed");
    const handed = [...context.textReaders.values()].map(t => t().key);
    await drafts.save();
    const early = [stored.textOf("c1"), handed.length, handed.includes("c1 kept"), context.forgottenTexts.length];

    finish(null);
    await Wait.until(() => expect(context.forgottenTexts).toEqual(["c1 kept"]));

    expect([early, stored.textOf("c1")]).toEqual([["typed", 1, false, 0], "typed\n\nkept"]);
  });

  it("puts a message that two windows got back into its chat once, with what one of them typed after it", async () => {
    context.keptTexts = [kept("c1", "kept")];
    const saves = [stored.holdSave(), stored.holdSave()];
    const windows = [startAgain(), startAgain()];
    const [first, box] = await Promise.all(windows.map(t => DraftBox.openAsync(t)));
    await Wait.until(() => expect(context.count(MethodName.DraftSave)).toBe(2));
    box?.type("kept, and more");

    for (const save of saves) {
      save.resolve(null);
      await Wait.until(() => expect(stored.textOf("c1")).toBe("kept"));
    }
    await windows[1]?.save();

    expect([first?.text, box?.text, stored.textOf("c1"), new Set(context.forgottenTexts)]).toEqual(["kept", "kept, and more", "kept, and more", new Set(["c1 kept"])]);
  });

  it("leaves a kept text that it can't read on the device, says so in the log, and puts the others back", async () => {
    context.keptTexts = [new KeptText("other", "other", "{}"), kept("c1", "kept")];

    const box = await DraftBox.openAsync(services.provide());
    await Wait.until(() => expect(context.forgottenTexts).toEqual(["c1 kept"]));

    expect([box.text, context.lines.filter(t => t.startsWith(Resources.formatKeptTextNotUsed(""))).length]).toEqual(["kept", 1]);
  });

  it("keeps a message whole and puts it back once when the app quits again before it is saved, and when its save reached the disk without an answer", async () => {
    const box = await DraftBox.openAsync(services.provide());
    stored.losesSaves = true;
    box.type("Hello wor");
    await box.draft.flush();
    box.type("Hello world");
    context.keptTexts = [...context.textReaders.values()].map(t => t());
    stored.losesSaves = false;
    stored.holdSave();
    const second = await DraftBox.openAsync(startAgain());
    await Wait.until(() => expect(second.text).toBe("Hello world"));
    second.type("Hello world!");
    context.keptTexts = [...context.keptTexts, ...[...context.textReaders.values()].slice(-1).map(t => t())];

    startAgain();
    await Wait.until(() => expect(new Set(context.forgottenTexts)).toEqual(new Set(context.keptTexts.map(t => t.key))));

    expect(stored.textOf("c1")).toBe("Hello world!");
  });

  it("removes a message kept for a chat that is gone, and shows it nowhere", async () => {
    context.refuse(MethodName.ChatRead, ErrorCode.NotFound, "The chat was not found.", "c9");
    context.keptTexts = [kept("c9", "kept")];

    const drafts = services.provide();
    await Wait.until(() => expect(context.forgottenTexts).toEqual(["c9 kept"]));

    expect([context.count(MethodName.DraftRead), drafts.count]).toEqual([0, 0]);
  });

  it("removes a kept message whose chat is deleted while its draft is read, and saves nothing of it", async () => {
    await store.initialize();
    const read = stored.holdRead();
    context.keptTexts = [kept("c1", "kept")];
    const drafts = services.provide();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    read.resolve(null);
    await Wait.until(() => expect([context.forgottenTexts, drafts.count]).toEqual([["c1 kept"], 0]));

    expect(context.count(MethodName.DraftSave)).toBe(0);
  });

  it("goes on without the kept messages when the device can't give them, and says so in the log", async () => {
    context.keptTextsFailure = new Error("no answer");

    const box = await DraftBox.openAsync(services.provide());
    await Wait.until(() => expect(context.lines).toContain(Resources.formatKeptTextNotUsed("Error: no answer")));

    expect(box.text).toBe("");
  });

  it("names a chat with a very long title by its start", () => {
    expect(Resources.formatKeptMessageName("a".repeat(201))).toBe(`Your unsent message in “${"a".repeat(200)}…”`);
  });
});
