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
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { Resources } from "../../../src/resources";
import { DraftBox } from "../../fixtures/draft-box.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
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

  const question = (): string | undefined => {
    TestBed.tick();
    return document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim();
  };
  const answer = (button: string): void => {
    TestBed.tick();
    Required.of(document.querySelector<HTMLButtonElement>(`nol-teamrun-confirm-dialog ${button}`)).click();
    TestBed.tick();
  };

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

    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsFailed([SampleData.conversation.title, Resources.untitledConversation]));
  });

  it("refuses the close at once while a typed chat's draft is still read, keeps what was typed, and saves it at the next close", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsWaiting([Resources.untitledConversation]));
    expect([box.text, stored.textOf("c1")]).toEqual(["typed", "old"]);

    read.resolve(null);
    await Wait.until(() => expect(box.text).toBe("old\n\ntyped"));
    await drafts.save();
    expect([box.text, stored.textOf("c1"), clock.remaining]).toEqual(["old\n\ntyped", "old\n\ntyped", []]);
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
    const refused = expect(drafts.save()).rejects.toThrow(Resources.formatDraftsWaiting([Resources.untitledConversation]));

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
    const closings = [drafts.save(), drafts.save()].map(t => expect(t).rejects.toThrow(Resources.formatDraftsFailed([Resources.untitledConversation])));

    stored.refusesSaves = true;
    save.resolve(null);
    await Promise.all(closings);
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    const unsaved = [drafts.count, stored.textOf("c1")];
    stored.refusesSaves = false;
    await drafts.save();

    expect([unsaved, drafts.count, stored.textOf("c1")]).toEqual([[1, null], 0, "typed"]);
  });

  it("keeps every file of a draft two windows' files take over the limit, says why it isn't saved, and refuses the close until files are removed", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    const theirs = Array.from({ length: ProtocolResources.maximumAttachments }, (_, i) => `theirs-${i}.txt`);
    stored.store("c1", "theirs", theirs.map(t => new AttachmentInput(t, "text/plain", null, `D:/data/${t}`)));
    box.type("mine", [new PickedAttachment(new File(["a"], "mine.txt", { type: "text/plain" }))]);
    box.draft.release();

    await expect(drafts.save()).rejects.toThrow(Resources.formatDraftsFailed([Resources.untitledConversation]));
    const said = context.noticeText();
    const reopened = new DraftBox(drafts);
    await reopened.opened;
    const held = [reopened.text, reopened.attachments.map(t => t.name)];
    const before = stored.filesOf("c1");
    reopened.type(reopened.text, reopened.attachments.slice(1));
    await drafts.save();

    expect([said, held, before]).toEqual([Resources.formatDraftNotSaved(Resources.attachmentLimitExceeded), ["theirs\n\nmine", [...theirs, "mine.txt"]], theirs]);
    expect([stored.textOf("c1"), stored.filesOf("c1")]).toEqual(["theirs\n\nmine", [...theirs.slice(1), "mine.txt"]]);
  });

  it("refuses the close at once while a waiting message's edit holds changed words, until the edit or its tab ends", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.isEditing = true;

    await expect(drafts.save()).rejects.toThrow(Resources.formatEditsOpen([Resources.untitledConversation]));

    box.draft.release();
    await expect(drafts.save()).resolves.toBeUndefined();
  });

  it("asks to discard a message whose save keeps failing once the close is refused again, keeps it on Close, and lets the window close once it is discarded", async () => {
    stored.store("c1", "old");
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("old and new");
    stored.refusesSaves = true;
    const failed = Resources.formatDraftsFailed([Resources.untitledConversation]);

    await expect(drafts.save()).rejects.toThrow(failed);
    const first = question();
    await expect(drafts.save()).rejects.toThrow(failed);
    await expect(drafts.save()).rejects.toThrow(failed);
    const asked = document.querySelectorAll("nol-teamrun-confirm-dialog").length;
    const second = question();
    const focused = document.activeElement?.textContent?.trim();
    answer(".nol-teamrun-cancel");
    const kept = box.text;
    await expect(drafts.save()).rejects.toThrow(failed);
    answer(".nol-teamrun-confirm");
    await drafts.save();

    expect([first, asked, second, focused, kept])
      .toEqual([undefined, 1, Resources.formatDiscardText([Resources.untitledConversation]), Resources.keepDraftLabel, "old and new"]);
    expect([box.text, stored.textOf("c1"), question()]).toEqual(["old", "old", undefined]);
  });

  it("asks to discard what was typed in a chat whose draft never loads, and keeps the stored draft", async () => {
    stored.store("c1", "old");
    const read = stored.holdRead();
    const drafts = provide();
    const box = new DraftBox(drafts);
    box.type("typed");

    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    answer(".nol-teamrun-confirm");
    const closing = drafts.save();
    clock.advance(Resources.draftCloseTimeout);
    await closing;
    read.resolve(null);
    await box.opened;

    expect([box.text, stored.textOf("c1"), context.count(MethodName.DraftSave)]).toEqual(["old", "old", 0]);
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
