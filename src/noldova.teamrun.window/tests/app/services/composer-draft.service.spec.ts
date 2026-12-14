/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { AttachmentInput, ChatIdParams, Draft, DraftSaveParams, ErrorCode, EventName, MessageAttachment, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { DraftUnreadableException } from "../../../src/app/exceptions/draft-unreadable.exception";
import type { ComposerAttachment } from "../../../src/app/models/composer-attachment";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ComposerDraftService", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let drafts: ComposerDraftService;
  let clock: FakeClock;

  const draft = (text: string, conversationId: string = "c1", attachments: readonly ComposerAttachment[] = []): ComposerDraft =>
    new ComposerDraft(conversationId, text, attachments);
  const saved = (): DraftSaveParams[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.DraftSave))
    .map(t => DraftSaveParams.fromJson(t.parameters));
  const stored = (revision: number): Draft => new Draft("c1", "hello", [], [], revision, SampleData.timestamp);
  const answerSaves = (): void => {
    let revision = 0;
    context.answer(MethodName.DraftSave, t => SampleData.savedDraft(DraftSaveParams.fromJson(t), ++revision).toJson());
  };

  beforeEach(() => {
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
    TestBed.configureTestingModule({
      providers: [ComposerDraftService, { provide: ChatStoreService, useValue: store }, { provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }]
    });
    drafts = TestBed.inject(ComposerDraftService);
  });

  afterEach(() => {
    store.dispose();
  });

  it("saves the latest draft once the interval has passed since the first change, and again after the next change", async () => {
    drafts.schedule(draft("h"));
    clock.advance(Resources.draftSaveInterval - 1);
    drafts.schedule(draft("he"));
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);
    await Wait.until(() => expect(saved().map(t => t.text)).toEqual(["he"]));

    drafts.schedule(draft("hey"));
    clock.advance(Resources.draftSaveInterval - 1);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);
    await Wait.until(() => expect(saved().map(t => t.text)).toEqual(["he", "hey"]));
  });

  it("saves a pending draft at once when asked, and nothing when nothing changed", async () => {
    drafts.schedule(draft("hello"));

    await drafts.save();
    await drafts.save();
    clock.advance(Resources.draftSaveInterval);
    await drafts.flush();

    expect(saved().map(t => t.text)).toEqual(["hello"]);
  });

  it("sends each new file once by a grant of its own, never its bytes, saves the draft by paths, and sends the stored path after", async () => {
    const chosen = [new File(["a"], "notes.txt", { type: "text/plain" }), new File(["b"], "more.txt", { type: "text/plain" })];
    const files = chosen.map(t => new PickedAttachment(t));

    drafts.schedule(draft("", "c1", files));
    await drafts.save();
    drafts.schedule(draft("with notes", "c1", files));
    await drafts.save();

    const prepared = context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.AttachmentPrepare))
      .map(t => AttachmentInput.fromJson(t.parameters));
    expect(prepared.map(t => [t.name, t.grant, t.data])).toEqual([["notes.txt", "grant-1", null], ["more.txt", "grant-2", null]]);
    expect(context.grantedFiles).toEqual(chosen);
    expect(context.count(MethodName.AttachmentDiscard)).toBe(2);
    const first = saved()[0];
    const second = saved()[1];
    expect(first?.attachments.map(t => [t.data, t.path]))
      .toEqual([[null, "D:/data/attachments/drafts/notes.txt"], [null, "D:/data/attachments/drafts/more.txt"]]);
    expect(second?.attachments.map(t => [t.data, t.path]))
      .toEqual([[null, "D:/data/attachments/drafts/c1/notes.txt"], [null, "D:/data/attachments/drafts/c1/more.txt"]]);
  });

  it("marks as saved only the files the saved draft holds", async () => {
    const files = [new File(["a"], "notes.txt"), new File(["b"], "more.txt")].map(t => new PickedAttachment(t));
    context.answer(MethodName.DraftSave, t => {
      const draft = SampleData.savedDraft(DraftSaveParams.fromJson(t), 1);
      return new Draft(draft.chatId, draft.text, draft.attachments.slice(0, 1), [], draft.revision, draft.updatedAt).toJson();
    });
    drafts.schedule(draft("", "c1", files));

    await drafts.save();

    expect(files.map(t => t.isSaved)).toEqual([true, false]);
  });

  it("discards the files it prepared when a file or the save fails, and says why", async () => {
    const files = [new File(["a"], "notes.txt"), new File(["b"], "more.txt")].map(t => new PickedAttachment(t));
    let prepared = 0;
    context.answer(MethodName.AttachmentPrepare, t => {
      if (++prepared === 2)
        throw new Error("prepare failed");
      return new MessageAttachment(AttachmentInput.fromJson(t).name, "text/plain", 1, "D:/data/attachments/drafts/notes.txt").toJson();
    });
    drafts.schedule(draft("", "c1", files));

    const saving = drafts.save();
    await expect(saving).rejects.toThrow(Resources.draftNotSaved);
    await expect(saving).rejects.toBeInstanceOf(DraftNotSavedException);
    expect(context.noticeText()).toBe(Resources.formatDraftNotSaved("prepare failed"));
    expect(context.count(MethodName.AttachmentDiscard)).toBe(1);
    expect(context.discardedGrants).toEqual(["grant-2"]);
    expect(saved()).toEqual([]);

    context.fail(MethodName.DraftSave, "disk full");
    await expect(drafts.save()).rejects.toThrow(Resources.draftNotSaved);
    expect(context.count(MethodName.AttachmentDiscard)).toBe(3);
    expect(context.discardedGrants).toEqual(["grant-2"]);
    expect(files.map(t => t.isSaved)).toEqual([false, false]);
  });

  it("says a draft saved on its interval whose file Core refuses for a link isn't saved, in the window's words, and saves it on a later interval once Core takes it", async () => {
    context.refuse(MethodName.AttachmentPrepare, ErrorCode.InvalidParams, "Refused.", "notes.txt", ProtocolResources.attachmentLinkRefusal);
    const files = [new PickedAttachment(new File(["a"], "notes.txt"))];
    drafts.schedule(draft("Keep me", "c1", files));

    clock.advance(Resources.draftSaveInterval);
    await Wait.until(() => expect(context.noticeText()).toBe(Resources.formatDraftNotSaved(Resources.attachmentLinkRefused)));
    expect(saved()).toEqual([]);

    context
      .answer(MethodName.AttachmentPrepare, t => new MessageAttachment(AttachmentInput.fromJson(t).name, "text/plain", 1, "D:/data/attachments/drafts/notes.txt").toJson());
    drafts.schedule(draft("Keep me", "c1", files));
    clock.advance(Resources.draftSaveInterval);

    await Wait.until(() => expect(saved().map(t => t.text)).toEqual(["Keep me"]));
    expect(files.map(t => t.isSaved)).toEqual([true]);
  });

  it("says a draft whose file the window can't grant isn't saved, and asks the runtime nothing for it", async () => {
    context.refusesGrants = true;
    drafts.schedule(draft("", "c1", [new PickedAttachment(new File(["a"], "notes.txt"))]));

    await expect(drafts.save()).rejects.toThrow(Resources.draftNotSaved);

    expect(context.noticeText()).toBe(Resources.formatDraftNotSaved(Resources.attachmentReadFailed));
    expect(context.count(MethodName.AttachmentPrepare)).toBe(0);
    expect(saved()).toEqual([]);
  });

  it("waits the interval it is given", async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [ComposerDraftService, { provide: ChatStoreService, useValue: store }, { provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock },
      { provide: ComposerDraftService.interval, useValue: 2000 }] });
    const slow = TestBed.inject(ComposerDraftService);

    slow.schedule(draft("hello"));
    clock.advance(1999);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);

    await Wait.until(() => expect(saved().map(t => t.text)).toEqual(["hello"]));
  });

  it("keeps a saved file's stored path", async () => {
    const attachment = new SavedAttachment(new MessageAttachment("a.txt", "text/plain", 1, "D:/kept/a.txt"));

    drafts.schedule(draft("", "c1", [attachment]));
    await drafts.save();

    expect(saved()[0]?.attachments[0]?.path).toBe("D:/kept/a.txt");
    expect(saved()[0]?.attachments[0]?.data).toBeNull();
  });

  it("says why a save failed, rejects the close's save step, and saves the same draft on the next try", async () => {
    context.fail(MethodName.DraftSave, "disk full");
    drafts.schedule(draft("hello"));

    await expect(drafts.save()).rejects.toThrow(Resources.draftNotSaved);
    expect(context.noticeText()).toBe(Resources.formatDraftNotSaved("disk full"));

    answerSaves();
    await drafts.save();
    expect(saved().map(t => t.text)).toEqual(["hello", "hello"]);
  });

  it("keeps a change made while a failing save ran over the draft that failed", async () => {
    context.answer(MethodName.DraftSave, () => {
      drafts.schedule(draft("newer"));
      throw new Error("disk full");
    });
    drafts.schedule(draft("older"));

    expect(await drafts.flush()).toBe(false);
    answerSaves();
    await drafts.save();

    expect(saved().map(t => t.text)).toEqual(["older", "newer"]);
  });

  it("reads a conversation's stored draft and discards that revision once", async () => {
    context.answer(MethodName.DraftRead, () => stored(7).toJson());

    expect((await drafts.restore("c1"))?.text).toBe("hello");
    await drafts.discard("c1");
    await drafts.discard("c1");

    expect(context.count(MethodName.DraftDiscard)).toBe(1);
    expect(context.parametersOf(MethodName.DraftDiscard)).toEqual({ chatId: "c1", revision: 7 });
  });

  it("bases each save on the revision it read or saved last, and on none once its read finds no draft", async () => {
    answerSaves();
    context.answer(MethodName.DraftRead, () => stored(7).toJson());
    await drafts.restore("c1");
    drafts.schedule(draft("one"));
    await drafts.save();
    drafts.schedule(draft("two"));
    await drafts.save();
    context.answer(MethodName.DraftRead, () => null);
    await drafts.restore("c1");
    drafts.schedule(draft("other", "c2"));
    await drafts.save();
    drafts.schedule(draft("four", "c2"));
    await drafts.save();

    expect(saved().map(t => [t.text, t.revision])).toEqual([["one", 7], ["two", 1], ["other", 0], ["four", 3]]);
  });

  it("tells its watchers of a save refused as stale, with no notice, drops what was pending, discards the files it prepared and saves nothing over the newer draft until it reads it", async () => {
    const refusedOver: string[] = [];
    const unwatch = drafts.onStale(t => refusedOver.push(t));
    context.answer(MethodName.DraftRead, () => stored(3).toJson())
      .refuse(MethodName.DraftSave, ErrorCode.Conflict, "The draft changed.", "c1");
    await drafts.restore("c1");

    drafts.schedule(draft("mine", "c1", [new PickedAttachment(new File(["a"], "notes.txt", { type: "text/plain" }))]));
    await drafts.save();
    await drafts.discard("c1");
    unwatch();
    drafts.schedule(draft("again"));
    await drafts.save();

    expect(refusedOver).toEqual(["c1"]);
    expect(context.noticeText()).toBeNull();
    expect(saved().map(t => [t.text, t.revision])).toEqual([["mine", 3], ["again", 0]]);
    expect(context.count(MethodName.AttachmentDiscard)).toBe(1);
    expect(context.count(MethodName.DraftDiscard)).toBe(0);
  });

  it("discards no draft that reached it after the count it is given, and the draft it read when given none", async () => {
    context.answer(MethodName.DraftRead, () => stored(3).toJson());
    await drafts.restore("c1");
    const arrivals = drafts.arrivalsOf("c1");
    context.answer(MethodName.DraftRead, () => stored(4).toJson());
    await drafts.restore("c1");

    await drafts.discard("c1", arrivals);
    const skipped = context.count(MethodName.DraftDiscard);
    await drafts.discard("c1");

    expect(skipped).toBe(0);
    expect(context.parametersOf(MethodName.DraftDiscard)).toEqual({ chatId: "c1", revision: 4 });
  });

  it("passes on a save's failure that is no stale refusal, and tells its watchers nothing", async () => {
    const refusedOver: string[] = [];
    drafts.onStale(t => refusedOver.push(t));
    vi.spyOn(store, "saveDraft").mockRejectedValue(new Error("lost"));
    drafts.schedule(draft("mine"));

    await expect(drafts.save()).rejects.toThrow("lost");

    expect(refusedOver).toEqual([]);
  });

  it("discards nothing it has neither read nor saved, so another window's draft stays", async () => {
    expect(await drafts.restore("c1")).toBeNull();

    await drafts.discard("c1");

    expect(context.count(MethodName.DraftDiscard)).toBe(0);
  });

  it("discards the revision it saved last, after the save in flight answers, and leaves the store free meanwhile", async () => {
    const response = new DeferredResponse();
    context.answer(MethodName.DraftSave, () => response.promise);
    drafts.schedule(draft("hello"));
    void drafts.flush();

    const discarding = drafts.discard("c1");
    await Promise.resolve();
    expect(context.count(MethodName.DraftDiscard)).toBe(0);
    expect(store.isBusy()).toBe(false);
    response.resolve(stored(3).toJson());
    await discarding;

    expect(context.parametersOf(MethodName.DraftDiscard)).toEqual({ chatId: "c1", revision: 3 });
  });

  it("drops the pending draft of the conversation it discards, and keeps another conversation's", async () => {
    drafts.schedule(draft("other", "c2"));
    await drafts.discard("c1");
    await drafts.save();
    expect(saved().map(t => t.chatId)).toEqual(["c2"]);

    drafts.schedule(draft("hello"));
    await drafts.discard("c1");
    await drafts.save();

    expect(saved()).toHaveLength(1);
    expect(context.count(MethodName.DraftDiscard)).toBe(0);
  });

  it("keeps the revision when a discard fails, and names it on the next try", async () => {
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).fail(MethodName.DraftDiscard, "locked");
    await drafts.restore("c1");

    await drafts.discard("c1");
    expect(context.noticeText()).toBe("locked");
    context.answer(MethodName.DraftDiscard, () => null);
    await drafts.discard("c1");

    expect(context.count(MethodName.DraftDiscard)).toBe(2);
    expect(context.parametersOf(MethodName.DraftDiscard)).toEqual({ chatId: "c1", revision: 4 });
  });

  it("saves the conversation it leaves before it reads the next one", async () => {
    drafts.schedule(draft("hello"));

    await drafts.restore("c2");

    expect(context.methods.filter(t => t.startsWith("teamrun.draft")))
      .toEqual([FakeWindowPartContext.qualify(MethodName.DraftSave), FakeWindowPartContext.qualify(MethodName.DraftRead)]);
  });

  it("keeps nothing typed in a conversation while its draft is read, and saves what is typed once the read answers", async () => {
    answerSaves();
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    const restoring = drafts.restore("c1");
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));

    drafts.schedule(draft("early"));
    response.resolve(stored(2).toJson());
    await restoring;
    await drafts.save();
    drafts.schedule(draft("later"));
    await drafts.save();

    expect(saved().map(t => [t.text, t.revision])).toEqual([["later", 2]]);
  });

  it("rejects with the reason a stored draft could not be read, saves nothing over it while a save's own read still fails, and when that read finds the draft, saves what was typed after it and tells its finder", async () => {
    answerSaves();
    const refusedOver: string[] = [];
    const unwatch = drafts.onFound(t => refusedOver.push(`${t.chatId}:${t.text}`));
    context.disconnect(MethodName.DraftRead, "unreadable");

    await expect(drafts.restore("c1"))
      .rejects.toStrictEqual(new DraftUnreadableException("c1", new RuntimeRequestException(FailureCode.Disconnected, "unreadable")));
    drafts.schedule(draft("hello"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    expect([context.noticeText(), saved(), context.count(MethodName.DraftRead), refusedOver]).toEqual([null, [], 2, []]);

    drafts.schedule(draft("ok"));
    context.answer(MethodName.DraftRead, () => stored(4).toJson());
    await drafts.save();
    expect([saved().map(t => [t.text, t.revision]), context.count(MethodName.DraftRead), refusedOver]).toEqual([[["hello\n\nok", 4]], 3, ["c1:hello"]]);

    unwatch();
    await drafts.restore("c1");
    drafts.schedule(draft("ok again"));
    await drafts.save();
    expect([saved().map(t => [t.chatId, t.text, t.revision]), context.count(MethodName.DraftRead)]).toEqual([[["c1", "hello\n\nok", 4], ["c1", "ok again", 4]], 4]);
  });

  it("joins what is handed over to the stored draft, with a blank line between, and tells its watchers", async () => {
    answerSaves();
    const joined: string[] = [];
    drafts.onStale(t => joined.push(t));
    context.answer(MethodName.DraftRead, () => stored(4).toJson());

    drafts.join(draft("typed"));
    await drafts.save();
    await drafts.save();

    expect([saved().map(t => [t.text, t.revision]), joined]).toEqual([[["hello\n\ntyped", 4]], ["c1"]]);
  });

  it("keeps what is handed over while the stored draft can't be read or the save fails or is refused as stale, adds what is handed over meanwhile, and saves all of it once", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    drafts.join(draft("one"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).fail(MethodName.DraftSave, "disk full");
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    context.refuse(MethodName.DraftSave, ErrorCode.Conflict, "The draft changed.", "c1");
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    let failures = 0;
    context.answer(MethodName.DraftSave, () => {
      if (failures++ === 0)
        drafts.join(draft("two"));
      throw new Error("disk full");
    });
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    await drafts.flush();
    const tries = saved().length;
    answerSaves();
    await drafts.save();
    await drafts.save();

    expect(saved().slice(tries).map(t => [t.text, t.revision])).toEqual([["hello\n\none\n\ntwo", 4]]);
  });

  it("keeps what was typed after a failed read when its save fails too, and joins it to the stored draft once", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).fail(MethodName.DraftSave, "disk full");
    drafts.schedule(draft("typed"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    const tries = saved().length;
    answerSaves();
    await drafts.save();

    expect(saved().slice(tries).map(t => [t.text, t.revision])).toEqual([["hello\n\ntyped", 4]]);
  });

  it("saves what is typed after a found draft its box hasn't shown after that draft each time, reads that draft again when another window changed it, and saves alone what comes once the box has", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).refuse(MethodName.DraftSave, ErrorCode.Conflict, "The draft changed.", "c1");
    drafts.schedule(draft("a"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    context.answer(MethodName.DraftRead, () => new Draft("c1", "newer", [], [], 6, SampleData.timestamp).toJson());
    answerSaves();
    await drafts.save();
    drafts.schedule(draft("ab"));
    await drafts.save();
    const seen = [drafts.see("c1"), drafts.see("c1")];
    drafts.schedule(draft("whole"));
    await drafts.save();

    expect([saved().map(t => [t.text, t.revision]), seen]).toEqual([[["hello\n\na", 4], ["newer\n\na", 6], ["newer\n\nab", 1], ["whole", 2]], [true, false]]);
  });

  it("removes nothing of a found draft its box hasn't shown when what was typed is cleared, and saves that draft alone", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).fail(MethodName.DraftSave, "disk full");
    drafts.schedule(draft("typed"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    answerSaves();
    const tries = saved().length;
    await drafts.discard("c1");
    await drafts.save();

    expect([saved().slice(tries).map(t => [t.text, t.revision]), context.count(MethodName.DraftDiscard)]).toEqual([[["hello", 4]], 0]);
  });

  it("joins what was typed after a found draft again when its saves fail until the chat's draft is read anew", async () => {
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => stored(4).toJson()).fail(MethodName.DraftSave, "disk full");
    drafts.schedule(draft("typed"));
    expect((await drafts.restore("c1"))?.text).toBe("hello");
    await drafts.flush();
    const tries = saved().length;
    answerSaves();
    await drafts.save();

    expect(saved().slice(tries).map(t => [t.text, t.revision])).toEqual([["hello\n\ntyped", 4]]);
  });

  it("saves no draft over a later one once the earlier one's save has failed", async () => {
    const held = new DeferredResponse();
    const texts: string[] = [];
    context.answer(MethodName.DraftSave, t => {
      const params = DraftSaveParams.fromJson(t);
      texts.push(params.text);
      return texts.length === 1 ? held.promise : SampleData.savedDraft(params, texts.length).toJson();
    });
    drafts.schedule(draft("earlier"));
    const first = drafts.flush();
    drafts.schedule(draft("later"));
    const second = drafts.flush();
    held.reject(new Error("disk full"));
    const answers = [await first, await second];
    await drafts.save();

    expect([answers, texts]).toEqual([[false, true], ["earlier", "later"]]);
  });

  it("says once which files typed after a found draft don't fit while its box hasn't shown it, and keeps them until there is room", async () => {
    const many = (count: number): MessageAttachment[] => Array.from({ length: count }, (_, index) => new MessageAttachment(`kept-${index}.txt`, "text/plain", 1, `D:/kept-${index}.txt`));
    const full = new Draft("c1", "hello", many(ProtocolResources.maximumAttachments), [], 4, SampleData.timestamp);
    const told = vi.spyOn(store, "tellFilesLeftOut");
    const early = new PickedAttachment(new File(["a"], "early.txt"));
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => full.toJson());
    answerSaves();
    drafts.schedule(draft("a", "c1", [early]));
    await drafts.save();
    drafts.schedule(draft("ab", "c1", [early]));
    await drafts.save();
    const before = saved().length;
    context.answer(MethodName.DraftRead, () => new Draft("c1", "hello", many(1), [], 7, SampleData.timestamp).toJson());
    await drafts.save();

    expect([told.mock.calls, before]).toEqual([[["c1", ["early.txt"]]], 2]);
    expect(saved().slice(before).map(t => [t.text, t.attachments.map(u => u.name), t.revision])).toEqual([["hello", ["kept-0.txt", "early.txt"], 7]]);
  });

  it("goes on saving after its box is gone until nothing is left, also what is typed or handed over later", async () => {
    context.disconnect(MethodName.DraftSave, "offline");
    const steps = context.saves.size;
    drafts.schedule(draft("typed", "c2"));
    drafts.close();
    await Wait.until(() => expect(saved()).toHaveLength(1));
    const during = [drafts.isHolding, context.saves.size - steps];
    answerSaves();
    EngineResync.request(context);
    await Wait.until(() => expect(context.saves.size).toBe(steps));
    drafts.join(draft("later"));
    await Wait.until(() => expect(context.saves.size).toBe(steps));

    expect([during, drafts.isHolding, saved().map(t => [t.chatId, t.text])]).toEqual([[true, 1], false, [["c2", "typed"], ["c2", "typed"], ["c1", "later"]]]);
  });

  it("lets a failure of a hand-over's save that is no stale refusal through", async () => {
    vi.spyOn(store, "saveDraft").mockRejectedValue(new Error("lost"));
    drafts.join(draft("typed"));

    await expect(drafts.save()).rejects.toThrow("lost");
  });

  it("drops what is handed over for a chat deleted before or while its stored draft is read", async () => {
    answerSaves();
    await store.initialize();
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    drafts.join(draft("dropped", "c2"));
    drafts.join(draft("gone"));
    drafts.drop("c2");
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    response.reject(new RuntimeRequestException(ErrorCode.NotFound, "The chat was not found."));
    await drafts.save();
    context.answer(MethodName.DraftRead, () => null);
    await drafts.save();

    expect(saved()).toEqual([]);
  });

  it("saves nothing for a hand-over dropped while its stored draft is read", async () => {
    answerSaves();
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    drafts.join(draft("typed"));
    const saving = drafts.save();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(1));

    drafts.drop("c1");
    response.resolve(null);
    await saving;

    expect(saved()).toEqual([]);
  });

  it("rejects with an unreadable draft when the stored draft isn't one", async () => {
    context.answer(MethodName.DraftRead, () => ({}));

    const failure = await drafts.restore("c1").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(DraftUnreadableException);
    expect(failure).toMatchObject({ conversationId: "c1", cause: expect.any(JsonException) });
  });

  it("lets a draft read failure other than a request's or the draft's own through, and saves what is typed next", async () => {
    answerSaves();
    const broken = new TypeError("broken");
    context.answer(MethodName.DraftRead, () => Promise.reject(broken));

    await expect(drafts.restore("c1")).rejects.toBe(broken);
    drafts.schedule(draft("hello"));
    await drafts.save();

    expect([saved().map(t => t.text), context.count(MethodName.DraftRead)]).toEqual([["hello"], 1]);
  });

  it("lets a save's read failure other than a request's or the draft's own through", async () => {
    answerSaves();
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    const broken = new TypeError("broken");
    context.answer(MethodName.DraftRead, () => Promise.reject(broken));
    drafts.schedule(draft("hello"));

    await expect(drafts.save()).rejects.toBe(broken);
    expect(saved()).toEqual([]);
  });

  it("keeps nothing for a chat deleted while a save's read after a failed one is under way, so later saves go on", async () => {
    answerSaves();
    await store.initialize();
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    const response = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => response.promise);
    drafts.schedule(draft("gone"));
    const saving = drafts.save();
    await Wait.until(() => expect(context.count(MethodName.DraftRead)).toBe(2));

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    response.reject(new RuntimeRequestException(ErrorCode.NotFound, "The chat was not found."));
    await saving;
    drafts.schedule(draft("other", "c2"));
    await drafts.save();

    expect([saved().map(t => [t.chatId, t.text]), context.count(MethodName.DraftRead)]).toEqual([[["c2", "other"]], 2]);
  });

  it("keeps a chat's draft pending while its read keeps failing and another chat's draft is typed and saved, and saves it once its read answers", async () => {
    answerSaves();
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    drafts.schedule(draft("first"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);

    drafts.schedule(draft("other", "c2"));
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);
    expect(saved().map(t => [t.chatId, t.text])).toEqual([["c2", "other"]]);
    context.answer(MethodName.DraftRead, () => null);
    await drafts.save();

    expect(saved().map(t => [t.chatId, t.text, t.revision])).toEqual([["c2", "other", 0], ["c1", "first", 0]]);
  });

  it("saves on no revision when a save's read after a failed one finds no draft, and reads nothing more once a restore has answered", async () => {
    answerSaves();
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c1")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => null);
    drafts.schedule(draft("hello"));
    await drafts.save();
    context.disconnect(MethodName.DraftRead, "unreadable");
    await expect(drafts.restore("c2")).rejects.toThrow("unreadable");
    context.answer(MethodName.DraftRead, () => stored(2).toJson());
    await drafts.restore("c2");
    drafts.schedule(draft("other", "c2"));
    await drafts.save();

    expect([saved().map(t => [t.chatId, t.text, t.revision]), context.count(MethodName.DraftRead)])
      .toEqual([[["c1", "hello", 0], ["c2", "other", 2]], 4]);
  });
});
