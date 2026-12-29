/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ChatArchive, ChatListPart, MethodName } from "@noldova/teamrun.protocol";

import { ArchivedNoteComponent } from "../../../../src/app/components/archived-note/archived-note.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ArchivedNoteComponent", () => {
  const chat = SampleData.conversation;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ArchivedNoteComponent>;
  let shown: WritableSignal<boolean>;
  let ended: number;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const note = (): HTMLElement | null => element().querySelector<HTMLElement>(".note");
  const create = async (archive: ChatArchive | null, chatId: string | null = chat.id): Promise<void> => {
    shown = signal(true);
    ended = 0;
    context = SampleData.createContext()
      .answer(MethodName.ChatList, () => Object.isNull(archive) ? [chat.toJson()] : [])
      .answer(MethodName.ChatListArchived, () => new ChatListPart(Object.isNull(archive) ? [] : [chat.withArchive(archive)], null).toJson())
      .answer(MethodName.ChatArchiveSeen, () => chat.withArchive(new ChatArchive("t", "t2")).toJson())
      .answer(MethodName.ChatUnarchive, () => chat.toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() }, ChatStoreService.provider]
    });
    fixture = TestBed.createComponent(ArchivedNoteComponent);
    fixture.componentRef.setInput("chatId", chatId);
    fixture.componentInstance.ended.subscribe(() => ended++);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(TestBed.inject(ChatStoreService).hasConversation(chat.id)).toBe(true));
    await fixture.whenStable();
  };

  afterEach(() => ChatStoreService.release(context));

  it("says in an archived chat that a message brings it back, and takes it back with Unarchive, then gives the focus on", async () => {
    await create(new ChatArchive("t"));
    const text = Required.of(note()).querySelector(".said")?.textContent;

    PartReads.buttonOf(Required.of(element().querySelector<HTMLElement>("button"))).click();
    await Wait.until(() => expect(note()).toBeNull());

    expect(text).toBe(Resources.archivedChatNote);
    expect([ended, context.count(MethodName.ChatArchiveSeen)]).toEqual([1, 0]);
  });

  it("keeps the note and the focus when the chat can't be taken back", async () => {
    await create(new ChatArchive("t"));
    context.fail(MethodName.ChatUnarchive, "The disk is full.");

    PartReads.buttonOf(Required.of(element().querySelector<HTMLElement>("button"))).click();
    await Wait.until(() => expect(context.noticeText()).toBe("The disk is full."));

    expect([Object.isNull(note()), ended]).toEqual([false, 0]);
  });

  it("says nothing in a chat that isn't archived, or without a chat", async () => {
    await create(null);
    const listed = note();
    fixture.componentRef.setInput("chatId", null);
    await fixture.whenStable();

    expect([listed, note()]).toEqual([null, null]);
  });

  it("notes the person has seen the news of the chat only while it is on screen", async () => {
    await create(null);
    shown.set(false);
    await fixture.whenStable();
    const store = TestBed.inject(ChatStoreService);
    context.answer(MethodName.ChatArchive, () => chat.withArchive(new ChatArchive("t", "t", true)).toJson());
    await store.archiveConversation(chat.id, false);
    await fixture.whenStable();
    const hidden = context.count(MethodName.ChatArchiveSeen);

    shown.set(true);
    await Wait.until(() => expect(store.conversation(chat.id)?.archive?.hasNews).toBe(false));

    expect([hidden, context.count(MethodName.ChatArchiveSeen)]).toEqual([0, 1]);
  });
});
