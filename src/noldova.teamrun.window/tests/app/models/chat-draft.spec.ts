/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { AttachmentInput, ChatIdParams, Draft, DraftSaveParams, ErrorCode, EventName, MessageAttachment, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../../../src/app/exceptions/draft-unreadable.exception";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { DraftBox } from "../../fixtures/draft-box.fixture";
import { DraftRequests } from "../../fixtures/draft-requests.fixture";
import { DraftTexts } from "../../fixtures/draft-texts.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { StoredDrafts } from "../../fixtures/stored-drafts.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatDraft", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let drafts: ComposerDraftService;
  let clock: FakeClock;

  beforeEach(() => {
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
    drafts = ComposerDraftService.of(context, store, clock, Resources.draftSaveInterval);
    DraftRequests.answerSaves(context);
  });

  afterEach(() => {
    store.dispose();
  });

  it("saves the latest draft once the interval has passed since the first change, and again after the next change", async () => {
    const box = await DraftBox.openAsync(drafts);
    box.type("h");
    clock.advance(Resources.draftSaveInterval - 1);
    box.type("he");
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);
    await Wait.until(() => expect(DraftRequests.saved(context).map(t => t.text)).toEqual(["he"]));

    box.type("hey");
    clock.advance(Resources.draftSaveInterval - 1);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);
    await Wait.until(() => expect(DraftRequests.saved(context).map(t => t.text)).toEqual(["he", "hey"]));
  });

  it("saves a pending draft at once when asked, and nothing when nothing changed", async () => {
    const box = await DraftBox.openAsync(drafts);
    box.type("hello");

    await drafts.save();
    await drafts.save();
    clock.advance(Resources.draftSaveInterval);
    await box.draft.flush();

    expect(DraftRequests.saved(context).map(t => t.text)).toEqual(["hello"]);
  });

  it("takes the text at the moment it writes, however many saves wait, and saves again what is typed while a close's save runs", async () => {
    const stored = new StoredDrafts(context);
    const held = stored.holdSave();
    const box = await DraftBox.openAsync(drafts);
    box.type("a");
    const first = box.draft.flush();
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));
    box.type("ab");
    const second = box.draft.flush();
    const third = box.draft.flush();
    box.type("abc");
    const closing = drafts.save();

    held.resolve(null);
    await Promise.all([first, second, third, closing]);

    expect(DraftRequests.saved(context).map(t => [t.text, t.revision])).toEqual([["a", 0], ["abc", 1]]);
  });

  it("sends each new file once by a grant of its own, never its bytes, saves the draft by paths, and sends the stored path after", async () => {
    const chosen = [new File(["a"], "notes.txt", { type: "text/plain" }), new File(["b"], "more.txt", { type: "text/plain" })];
    const box = await DraftBox.openAsync(drafts);

    box.type("", chosen.map(t => new PickedAttachment(t)));
    await drafts.save();
    box.type("with notes");
    await drafts.save();

    const prepared = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.AttachmentPrepare))
      .map(t => AttachmentInput.fromJson(t.parameters));
    expect(prepared.map(t => [t.name, t.grant, t.data])).toEqual([["notes.txt", "grant-1", null], ["more.txt", "grant-2", null]]);
    expect(context.grantedFiles).toEqual(chosen);
    expect(context.count(MethodName.AttachmentDiscard)).toBe(2);
    expect(DraftRequests.saved(context).map(t => t.attachments.map(u => [u.data, u.path]))).toEqual([
      [[null, "D:/data/attachments/drafts/notes.txt"], [null, "D:/data/attachments/drafts/more.txt"]],
      [[null, "D:/data/attachments/drafts/c1/notes.txt"], [null, "D:/data/attachments/drafts/c1/more.txt"]]
    ]);
  });

  it("marks as saved only the files the saved draft holds, and keeps a saved file's stored path", async () => {
    context.answer(MethodName.DraftSave, t => {
      const draft = SampleData.savedDraft(DraftSaveParams.fromJson(t), 1);
      return new Draft(draft.chatId, draft.text, draft.attachments.slice(0, 2), [], draft.revision, draft.updatedAt).toJson();
    });
    const files = [new SavedAttachment(new MessageAttachment("a.txt", "text/plain", 1, "D:/kept/a.txt")), DraftTexts.picked(), DraftTexts.picked("more.txt")];
    const box = await DraftBox.openAsync(drafts);
    box.type("", files);

    await drafts.save();

    expect(DraftRequests.saved(context)[0]?.attachments[0]?.path).toBe("D:/kept/a.txt");
    expect(files.map(t => t.isSaved)).toEqual([true, true, false]);
  });

  it("discards the files it prepared when a file or the save fails, says why, and refuses the close", async () => {
    const files = [DraftTexts.picked(), DraftTexts.picked("more.txt")];
    let prepared = 0;
    context.answer(MethodName.AttachmentPrepare, t => {
      if (++prepared === 2)
        throw new Error("prepare failed");
      return new MessageAttachment(AttachmentInput.fromJson(t).name, "text/plain", 1, "D:/data/attachments/drafts/notes.txt").toJson();
    });
    const box = await DraftBox.openAsync(drafts);
    box.type("", files);

    const saving = drafts.save();
    await expect(saving).rejects.toThrow(Resources.formatDraftsNotSaved([Resources.untitledConversation], ["prepare failed"]));
    await expect(saving).rejects.toBeInstanceOf(DraftNotSavedException);
    expect(context.noticeText()).toBeNull();
    expect(context.count(MethodName.AttachmentDiscard)).toBe(1);
    expect(DraftRequests.saved(context)).toEqual([]);

    context.fail(MethodName.DraftSave, "disk full");
    box.type("more");
    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsNotSaved([Resources.untitledConversation], ["disk full"]));
    expect(context.count(MethodName.AttachmentDiscard)).toBe(3);
    expect(files.map(t => t.isSaved)).toEqual([false, false]);
  });

  it("says a draft saved on its interval whose file Core refuses for a link isn't saved, in the window's words, and saves it on a later interval once Core takes it", async () => {
    context.refuse(MethodName.AttachmentPrepare, ErrorCode.InvalidParams, "Refused.", "notes.txt", ProtocolResources.attachmentLinkRefusal);
    const files = [DraftTexts.picked()];
    const box = await DraftBox.openAsync(drafts);
    box.type("Keep me", files);

    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.noticeText()).toBe(Resources.formatDraftNotSaved(Resources.attachmentLinkRefused)));
    expect(DraftRequests.saved(context)).toEqual([]);

    context
      .answer(MethodName.AttachmentPrepare, t => new MessageAttachment(AttachmentInput.fromJson(t).name, "text/plain", 1, "D:/data/attachments/drafts/notes.txt").toJson());
    box.type("Keep me");
    clock.advance(Resources.draftSaveInterval);

    await Wait.until(() => expect(files.map(t => t.isSaved)).toEqual([true]));
    expect(DraftRequests.saved(context).map(t => t.text)).toEqual(["Keep me"]);
  });

  it("says a draft whose file the window can't grant isn't saved, and asks the runtime nothing for it", async () => {
    context.refusesGrants = true;
    const box = await DraftBox.openAsync(drafts);
    box.type("", [DraftTexts.picked()]);

    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsNotSaved([Resources.untitledConversation], [Resources.attachmentReadFailed]));

    expect(context.noticeText()).toBeNull();
    expect(context.count(MethodName.AttachmentPrepare)).toBe(0);
    expect(DraftRequests.saved(context)).toEqual([]);
  });

  it("keeps a change made while a failing save ran over the draft that failed", async () => {
    const box = await DraftBox.openAsync(drafts);
    context.answer(MethodName.DraftSave, () => {
      box.type("newer");
      throw new Error("disk full");
    });
    box.type("older");

    expect(await box.draft.flush()).toBe(false);
    DraftRequests.answerSaves(context);
    await drafts.save();

    expect(DraftRequests.saved(context).map(t => t.text)).toEqual(["older", "newer"]);
  });

  it("bases each save on the revision it read or saved last, and on none once its read finds no draft", async () => {
    context.answer(MethodName.DraftRead, t => ChatIdParams.fromJson(t).chatId === "c1" ? SampleData.draftState(DraftTexts.hello(7)) : SampleData.draftState(null));
    const box = await DraftBox.openAsync(drafts);
    const other = await DraftBox.openAsync(drafts, "c2");
    expect(box.text).toBe("hello");

    box.type("one");
    await drafts.save();
    box.type("two");
    await drafts.save();
    other.type("other");
    await drafts.save();

    expect(DraftRequests.saved(context).map(t => [t.text, t.revision])).toEqual([["one", 7], ["two", 1], ["other", 0]]);
  });

  it("discards the draft's revision at once when its text is cleared, and once", async () => {
    context.answer(MethodName.DraftRead, () => SampleData.draftState(DraftTexts.hello(7)));
    const box = await DraftBox.openAsync(drafts);

    box.type("");
    await box.draft.flush();
    box.type("");
    await box.draft.flush();

    expect(context.count(MethodName.DraftDiscard)).toBe(1);
    expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 7 });
  });

  it("discards the revision it saved last, after the save in flight answers, and leaves the store free meanwhile", async () => {
    const response = new DeferredResponse();
    context.answer(MethodName.DraftSave, () => response.promise);
    const box = await DraftBox.openAsync(drafts);
    box.type("hello");
    void box.draft.flush();
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));

    box.type("");
    const discarding = box.draft.flush();
    await Promise.resolve();
    expect(context.count(MethodName.DraftDiscard)).toBe(0);
    expect(store.isBusy()).toBe(false);
    response.resolve(DraftTexts.hello(3).toJson());
    await discarding;

    expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 3 });
  });

  it("keeps what a tab writes while it sends as its own text, and gives the latest back when the send and its retry fail", async () => {
    context.answer(MethodName.DraftRead, () => SampleData.draftState(DraftTexts.hello(4)));
    const box = await DraftBox.openAsync(drafts);
    box.type("hello more");

    box.draft.startSending();
    box.type("hello more, again");
    box.draft.endSending(false);
    box.draft.startSending();
    box.draft.endSending(false);
    box.show();

    expect(box.text).toBe("hello more, again");
  });

  it("keeps the revision when a discard fails without holding back the close, shows no sent text to the next tab, and names the revision on the next try", async () => {
    context.answer(MethodName.DraftRead, () => SampleData.draftState(DraftTexts.hello(4))).fail(MethodName.DraftDiscard, "locked");
    const box = await DraftBox.openAsync(drafts);

    box.draft.startSending();
    box.draft.endSending(true);
    await drafts.save();
    box.draft.release();
    const next = await DraftBox.openAsync(drafts);
    expect([context.noticeText(), next.text, drafts.count]).toEqual(["locked", "", 1]);
    context.answer(MethodName.DraftDiscard, () => SampleData.draftState(null, 5));
    await drafts.save();

    expect(context.parametersOf(MethodName.DraftDiscard)).toMatchObject({ chatId: "c1", revision: 4 });
    next.draft.release();
    await Wait.until(() => expect(drafts.count).toBe(0));
  });

  it("puts what is typed while a draft is read below that draft, after an empty line, and saves both on the next interval", async () => {
    const response = new DeferredResponse();
    const kept = new MessageAttachment("a.txt", "text/plain", 1, "D:/kept/a.txt");
    context.answer(MethodName.DraftRead, () => response.promise);
    const box = new DraftBox(drafts);
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));

    box.type("ear");
    box.type("early");
    expect(clock.remaining).toEqual([]);
    response.resolve(SampleData.draftState(new Draft("c1", "hello", [kept], ["gone.txt"], 2, SampleData.timestamp)));
    await box.opened;
    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));

    expect([box.text, box.missing]).toEqual(["hello\n\nearly", ["gone.txt"]]);
    expect(DraftRequests.saved(context).map(t => [t.text, t.revision, t.attachments.map(u => u.path)])).toEqual([["hello\n\nearly", 2, ["D:/kept/a.txt"]]]);
  });

  it("saves nothing once what was typed while a draft is read is empty again", async () => {
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    const box = new DraftBox(drafts);
    box.type("early");
    box.type(" ");
    await drafts.save();

    response.resolve(SampleData.draftState(DraftTexts.hello(2)));
    await box.opened;
    await drafts.save();

    expect([box.text, DraftRequests.saved(context)]).toEqual(["hello", []]);
  });

  it("keeps the text and the new file of a save refused as stale below the newer draft, says nothing, and discards the file it prepared", async () => {
    const drafted = new StoredDrafts(context);
    const box = await DraftBox.openAsync(drafts);
    const attachment = DraftTexts.picked();
    const dispose = vi.spyOn(attachment, "dispose");
    box.type("mine", [attachment]);
    drafted.store("c1", "theirs");

    await box.draft.flush();
    const refused = [box.text, box.attachments, dispose.mock.calls.length, context.count(MethodName.AttachmentDiscard), context.noticeText()];
    box.type(`${box.text}, next`);
    await drafts.save();

    expect(refused).toEqual(["theirs\n\nmine", [attachment], 0, 1, null]);
    expect([box.text, drafted.textOf("c1")]).toEqual(["theirs\n\nmine, next", "theirs\n\nmine, next"]);
  });

  it("says nothing when the newer draft a refused save finds leaves the box as it is", async () => {
    const drafted = new StoredDrafts(context);
    drafted.store("c1", "hello");
    const box = await DraftBox.openAsync(drafts);
    drafted.store("c1", "hello");

    box.type("hello, changed");
    await drafts.save();

    expect([box.text, drafted.textOf("c1"), context.noticeText()]).toEqual(["hello, changed", "hello, changed", null]);
  });

  it("keeps what is typed while a save that is refused as stale runs", async () => {
    const drafted = new StoredDrafts(context);
    const save = drafted.holdSave();
    const box = await DraftBox.openAsync(drafts);
    box.type("A");
    const saving = box.draft.flush();
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));
    box.type("AB");
    drafted.store("c1", "theirs");

    save.resolve(null);
    await saving;
    const shown = box.text;
    clock.advance(Resources.draftSaveInterval);

    await Wait.until(() => expect(drafted.textOf("c1")).toBe("theirs\n\nAB"));
    expect([shown, box.text]).toEqual(["theirs\n\nAB", "theirs\n\nAB"]);
  });

  it.each([
    ["one\ntwo, changed", "theirs\n\ntwo, changed"],
    ["one\ntwo\nthree", "theirs\n\nthree"],
    ["one", "theirs"]
  ])("keeps only the lines changed since the last save when the next one is refused as stale, for %j", async (typed, kept) => {
    const drafted = new StoredDrafts(context);
    drafted.store("c1", "one\ntwo");
    const box = await DraftBox.openAsync(drafts);
    drafted.store("c1", "theirs");

    box.type(typed);
    await drafts.save();

    expect([box.text, drafted.textOf("c1")]).toEqual([kept, kept]);
  });

  it("lets the previews of the files a refused save's newer draft replaces go", async () => {
    const kept = new MessageAttachment("a.txt", "text/plain", 1, "D:/kept/a.txt");
    context.answer(MethodName.DraftRead, () => SampleData.draftState(new Draft("c1", "hello", [kept], [], 2, SampleData.timestamp)));
    const box = await DraftBox.openAsync(drafts);
    const dispose = box.attachments.map(t => vi.spyOn(t, "dispose"));
    const drafted = new StoredDrafts(context);
    drafted.store("c1", "theirs");

    box.type("hello, changed");
    await drafts.save();

    expect([box.attachments, dispose.map(t => t.mock.calls.length), drafted.textOf("c1")]).toEqual([[], [1], "theirs\n\nhello, changed"]);
  });

  it("puts nothing twice when a save was stored and only its answer got lost", async () => {
    const drafted = new StoredDrafts(context);
    const box = await DraftBox.openAsync(drafts);
    const attachment = DraftTexts.picked();
    box.type("mine", [attachment]);
    drafted.losesSaves = true;
    await box.draft.flush();
    drafted.losesSaves = false;
    box.type("mine, next");

    await drafts.save();

    expect([box.text, drafted.textOf("c1"), box.attachments, attachment.isSaved]).toEqual(["mine, next", "mine, next", [attachment], true]);
  });

  it("puts nothing twice when a save with a file saved before was stored and only its answer got lost", async () => {
    const drafted = new StoredDrafts(context);
    const box = await DraftBox.openAsync(drafts);
    const attachment = DraftTexts.picked();
    box.type("mine", [attachment]);
    await box.draft.flush();
    box.type("mine, more");
    drafted.losesSaves = true;
    await box.draft.flush();
    drafted.losesSaves = false;
    box.type("mine, next");

    await drafts.save();

    expect([box.text, drafted.textOf("c1"), box.attachments, drafted.filesOf("c1")]).toEqual(["mine, next", "mine, next", [attachment], ["notes.txt"]]);
  });

  it("keeps a word an input method composes below the newer draft of a save refused as stale, and saves both before the window closes", async () => {
    const drafted = new StoredDrafts(context);
    const box = await DraftBox.openAsync(drafts);
    box.isHeld = true;
    box.type("mine");
    drafted.store("c1", "theirs");

    await drafts.save();
    const during = box.text;
    box.isHeld = false;
    box.show();

    expect([during, box.text, drafted.textOf("c1")]).toEqual(["mine", "theirs\n\nmine", "theirs\n\nmine"]);
  });

  it("keeps what another tab types while a word is composed, and the word in one piece", async () => {
    const drafted = new StoredDrafts(context);
    const first = await DraftBox.openAsync(drafts);
    const second = await DraftBox.openAsync(drafts);
    second.isHeld = true;
    second.type("a");
    first.type("a\nb");
    second.type("ab");
    const between = first.text;
    first.type(`${first.text}\nc`);
    second.type("abc");
    second.isHeld = false;
    second.show();

    await drafts.save();

    expect([between, first.text, second.text, drafted.textOf("c1")]).toEqual(["ab\nb", ...Array.from({ length: 3 }, () => "abc\nb\nc")]);
  });

  it("keeps what another tab types while a word is composed over a message that was just sent", async () => {
    const drafted = new StoredDrafts(context);
    const first = await DraftBox.openAsync(drafts);
    const second = await DraftBox.openAsync(drafts);
    first.type("sent");
    second.isHeld = true;
    first.draft.startSending();
    first.draft.endSending(true);
    first.show();
    first.type("next");
    second.type("sent\nword");
    second.isHeld = false;
    second.show();

    await drafts.save();

    expect([first.text, second.text, drafted.textOf("c1")]).toEqual(Array.from({ length: 3 }, () => "next\n\nword"));
  });

  it("saves a closed tab's text below the newer draft when its save is refused as stale", async () => {
    const drafted = new StoredDrafts(context);
    const box = await DraftBox.openAsync(drafts);
    box.type("mine");
    drafted.store("c1", "theirs");

    box.draft.release();
    await Wait.until(() => expect(drafts.count).toBe(0));

    expect(drafted.textOf("c1")).toBe("theirs\n\nmine");
  });

  it("saves the stored text again when it is typed back while another text is saved", async () => {
    const drafted = new StoredDrafts(context);
    drafted.store("c1", "hello");
    const save = drafted.holdSave();
    const box = await DraftBox.openAsync(drafts);
    box.type("hello, changed");
    const saving = box.draft.flush();
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));
    box.type("hello");

    save.resolve(null);
    await saving;
    clock.advance(Resources.draftSaveInterval);

    await Wait.until(() => expect([DraftRequests.saved(context).length, drafted.textOf("c1")]).toEqual([2, "hello"]));
  });

  it("passes on a save's failure that is no stale refusal, and saves again after it", async () => {
    const failing = vi.spyOn(store, "saveDraft").mockRejectedValueOnce(new Error("lost"));
    const box = await DraftBox.openAsync(drafts);
    box.type("mine");

    await expect(drafts.save()).rejects.toThrow("lost");
    await drafts.save();

    expect([failing.mock.calls.length, DraftRequests.saved(context).map(t => t.text)]).toEqual([2, ["mine"]]);
  });

  it("says why a stored draft could not be read, saves nothing while a save's own read still fails, and puts the draft that read finds above what was typed", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    const box = new DraftBox(drafts);
    box.type("hel");
    await expect(box.opened)
      .rejects.toStrictEqual(new DraftUnreadableException("c1", new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    expect([context.noticeText(), DraftRequests.saved(context), box.text]).toEqual([null, [], "hel"]);

    context.answer(MethodName.DraftRead, () => SampleData.draftState(DraftTexts.hello(4)));
    await drafts.save();
    const found = box.text;
    box.type("ok again");
    await drafts.save();

    expect([found, context.count(MethodName.DraftRead)]).toEqual(["hello\n\nhel", 3]);
    expect(DraftRequests.saved(context).map(t => [t.text, t.revision])).toEqual([["hello\n\nhel", 4], ["ok again", 1]]);
  });

  it("saves nothing when what was typed is cleared while a save's read runs", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow("unreadable");
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    box.type("hel");
    const saving = drafts.save();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(2));

    box.type("");
    response.resolve(SampleData.draftState(DraftTexts.hello(4)));
    await saving;

    expect([box.text, DraftRequests.saved(context), context.count(MethodName.DraftDiscard)]).toEqual(["hello", [], 0]);
  });

  it("says a stored draft that isn't one is unreadable", async () => {
    context.answer(MethodName.DraftRead, () => ({}));

    const failure = await new DraftBox(drafts).opened.catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(DraftUnreadableException);
    expect(failure).toMatchObject({ conversationId: "c1", cause: expect.any(JsonException) });
  });

  it("lets a read failure other than a request's or the draft's own through, from a tab's read and from a save's", async () => {
    const broken = new TypeError("broken");
    context.answer(MethodName.DraftRead, () => Promise.reject(broken));
    const box = new DraftBox(drafts);

    await expect(box.opened).rejects.toBe(broken);
    box.type("hello");
    const refused = await drafts.save().catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(DraftNotSavedException);
    expect(refused).toHaveProperty("cause", broken);

    expect(DraftRequests.saved(context)).toEqual([]);
  });

  it("keeps nothing for a chat deleted while a save's read runs, so later saves go on", async () => {
    await store.initialize();
    context.disconnect(MethodName.DraftRead, "unreadable");
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow("unreadable");
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    box.type("gone");
    const saving = drafts.save();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(2));

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    response.reject(new RuntimeRequestException(ErrorCode.NotFound, "The chat was not found."));
    await saving;

    expect([DraftRequests.saved(context), context.count(MethodName.DraftRead)]).toEqual([[], 2]);
  });

  it("drops the text of a chat deleted while its box still holds it apart", async () => {
    await store.initialize();
    const box = await DraftBox.openAsync(drafts);
    box.type("gone");
    box.draft.startSending();

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    box.draft.endSending(false);
    box.show();
    await drafts.save();

    expect([box.text, DraftRequests.saved(context)]).toEqual(["", []]);
  });

  it("drops a chat Core answers is gone, with no second save", async () => {
    await store.initialize();
    context.refuse(MethodName.DraftSave, ErrorCode.NotFound, "The chat was not found.", "c1");
    const box = await DraftBox.openAsync(drafts);
    box.type("gone");

    await drafts.save();
    await drafts.save();

    expect(DraftRequests.saved(context)).toHaveLength(1);
  });

  it("keeps a chat's draft unsaved while its read keeps failing and another chat's is saved, and saves it once its read answers", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    const box = new DraftBox(drafts);
    await expect(box.opened).rejects.toThrow("unreadable");
    box.type("first");
    context.answer(MethodName.DraftRead, t => {
      if (ChatIdParams.fromJson(t).chatId === "c1")
        throw new RuntimeRequestException(FailureCode.Disconnected, "unreadable");
      return SampleData.draftState(null);
    });
    const other = await DraftBox.openAsync(drafts, "c2");

    other.type("other");
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    expect(DraftRequests.saved(context).map(t => [t.chatId, t.text])).toEqual([["c2", "other"]]);
    context.answer(MethodName.DraftRead, () => SampleData.draftState(null));
    await drafts.save();

    expect(DraftRequests.saved(context).map(t => [t.chatId, t.text, t.revision])).toEqual([["c2", "other", 0], ["c1", "first", 0]]);
  });

  it("gives text that isn't saved to the next tab, reads nothing for it, and lets the chat go once it is saved and no tab shows it", async () => {
    const box = await DraftBox.openAsync(drafts);
    const attachment = DraftTexts.picked("picture.txt");
    const dispose = vi.spyOn(attachment, "dispose");
    context.fail(MethodName.DraftSave, "disk full");
    box.type("kept", [attachment]);
    box.draft.release();
    expect(dispose).toHaveBeenCalledTimes(1);

    const next = await DraftBox.openAsync(drafts);
    expect([next.text, next.attachments, context.count(MethodName.DraftRead), drafts.count]).toEqual(["kept", [attachment], 1, 1]);
    DraftRequests.answerSaves(context);
    next.draft.release();

    await Wait.until(() => expect(drafts.count).toBe(0));
    expect(DraftRequests.saved(context).at(-1)?.text).toBe("kept");
  });

  it("keeps text being sent out of a tab opened meanwhile, drops it once it's sent, and shows it there when the send fails", async () => {
    for (const isSent of [true, false]) {
      const drafted = new StoredDrafts(context);
      const box = await DraftBox.openAsync(drafts);
      box.type("sending");
      box.draft.startSending();
      box.draft.release();
      const next = await DraftBox.openAsync(drafts);
      const during = next.text;

      box.draft.endSending(isSent);
      await drafts.save();
      next.draft.release();
      await Wait.until(() => expect(drafts.count).toBe(0));

      expect([during, next.text, drafted.textOf("c1")]).toEqual(isSent ? ["", "", null] : ["", "sending", "sending"]);
    }
  });

  it("shows one chat's draft in both its tabs, and keeps a busy one until it is free", async () => {
    const first = await DraftBox.openAsync(drafts);
    const second = await DraftBox.openAsync(drafts);
    second.isHeld = true;

    first.type("shared");
    const held = second.text;
    second.isHeld = false;
    second.show();
    second.type("shared too");

    expect([held, first.text, context.count(MethodName.DraftRead)]).toEqual(["", "shared too", 1]);
    first.draft.release();
    second.type("still here");
    await drafts.save();
    expect(DraftRequests.saved(context).at(-1)?.text).toBe("still here");
  });

  it("puts a text appended to a chat below its draft, whether a tab shows it or not", async () => {
    const drafted = new StoredDrafts(context);
    drafted.store("c1", "old");

    drafts.append(new ComposerDraft("c1", "edited", []));
    await Wait.until(() => expect(drafts.count).toBe(0));
    const box = await DraftBox.openAsync(drafts);
    const closed = box.text;
    drafts.append(new ComposerDraft("c1", "again", []));
    await drafts.save();

    expect([closed, box.text, drafted.textOf("c1")]).toEqual(["old\n\nedited", "old\n\nedited\n\nagain", "old\n\nedited\n\nagain"]);
  });

  it("registers text as unsaved as soon as it is typed, releases it once it is saved, and registers what is typed next anew", async () => {
    const stored = new StoredDrafts(context);
    const held = stored.holdSave();
    const box = await DraftBox.openAsync(drafts);
    const opened = context.unsavedTexts.size;

    box.type("h");
    box.type("hello");
    const typed = [context.unsavedTexts.size, context.unsavedTextCount];
    const saving = drafts.save();
    await Wait.until(() => expect(DraftRequests.saved(context)).toHaveLength(1));
    const during = context.unsavedTexts.size;
    held.resolve(null);
    await saving;
    const saved = context.unsavedTexts.size;
    box.type("hello again");

    expect([opened, typed, during, saved, context.unsavedTexts.size, context.unsavedTextCount]).toEqual([0, [1, 1], 1, 0, 1, 2]);
  });

  it("keeps unsaved text registered while a save fails and while it is sent, and releases it once it is sent or cleared", async () => {
    context.fail(MethodName.DraftSave, "disk full");
    const box = await DraftBox.openAsync(drafts);
    box.type("sent");
    await box.draft.flush();
    const failed = context.unsavedTexts.size;
    box.draft.startSending();
    const sending = context.unsavedTexts.size;
    box.draft.endSending(true);
    const sent = context.unsavedTexts.size;
    box.show();

    box.type("cleared");
    const typed = context.unsavedTexts.size;
    box.type("");

    expect([failed, sending, sent, typed, context.unsavedTexts.size]).toEqual([1, 1, 0, 1, 0]);
  });

  it("registers each chat's unsaved text on its own, and releases a deleted chat's", async () => {
    await store.initialize();
    const first = await DraftBox.openAsync(drafts);
    const second = await DraftBox.openAsync(drafts, "c2");
    first.type("first");
    second.type("second");
    const both = [...context.unsavedTexts];

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());

    expect([both.length, [...context.unsavedTexts]]).toEqual([2, both.slice(1)]);
  });
});
