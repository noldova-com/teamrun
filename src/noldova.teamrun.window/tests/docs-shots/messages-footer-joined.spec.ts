/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("the messages page's docs shot of two replies joined over one footer", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1000).toISOString();
  const chats = [new Chat("c1", "p1", "Release notes", at(0), at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Run the release checks and tell me what fails.")], null, at(0), null, at(0));
  const answered = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "47 pages pass. The changelog link on the install page fails: it points to a page that moved.")],
    SampleData.provenance, at(0), at(0), at(9), [], "builder", "Builder");
  const joined = new Message("r2", "c1", 2, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "I pointed the link to the new page. All 48 pages pass now.")],
    SampleData.provenance, at(12), at(12), at(13), [], "builder", "Builder");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shownReply = (id: string): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === id);

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, answered, joined], false, false).toJson());
    context.changeSetting(Resources.messageFooterSetting, Resources.messageFooterAlways);
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 60_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    element().style.width = "426px";
    element().style.height = "640px";
    element().style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows two replies under one name, the second on its own time row, each with a Copy of its own text, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(3), MarkdownWait.coldImport);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(["r1", "r2"].map(t => shownReply(t)?.querySelectorAll(".nol-message-copy").length)).toEqual([1, 1]);
      expect(["time-row", "follows-text"].map(t => shownReply("r2")?.classList.contains(t))).toEqual([true, true]);
    }, MarkdownWait.coldImport);
    const framed = shownReply("r2") ?? element();
    const rows = DocsShot.rowOf(framed).closest<HTMLElement>(".nol-virtual-list-rows");
    expect(rows, "the list rows the docs shot frames").not.toBeNull();
    await DocsShot.takeAsync("messages-footer-joined", rows ?? framed, true);
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    for (const id of ["r1", "r2"]) {
      Required.of(shownReply(id)?.querySelector<HTMLElement>(".nol-message-copy")).click();
      await Wait.until(() => expect(writer.texts).toHaveLength(id === "r1" ? 1 : 2));
    }
    expect(writer.texts).toEqual(["47 pages pass. The changelog link on the install page fails: it points to a page that moved.",
      "I pointed the link to the new page. All 48 pages pass now."]);
  });
});
