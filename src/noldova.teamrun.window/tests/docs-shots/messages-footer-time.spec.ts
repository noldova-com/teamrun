/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { DatePattern } from "@noldova/desktop.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { TimeFormats, provideTimeFormats } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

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

describe("the messages page's docs shot of a later reply's time on its footer's line", () => {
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
    [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, at(312)),
      SampleData.detail(1, DetailKind.Text, "I pointed the link to the new page. All 48 pages pass now.")],
    SampleData.provenance, at(312), at(312), at(325), [], "builder", "Builder");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shownReply = (id: string): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === id);
  const copyOf = (): HTMLElement | null | undefined => shownReply("r2")?.querySelector<HTMLElement>(".nol-message-copy");

  beforeEach(() => {
    AppearanceFixture.apply();
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, answered, joined], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 600_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki,
        provideTimeFormats(() => signal(new TimeFormats(t => DatePattern.format(t, Resources.defaultTimeFormat)))),
        { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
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

  it("shows the time of the second reply after Copy and Show stats while Copy has the focus, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(3), MarkdownWait.coldImport);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(copyOf()).toBeInstanceOf(HTMLElement);
      expect(shownReply("r2")?.querySelector("nol-message.nol-message-continuation")).not.toBeNull();
    }, MarkdownWait.coldImport);
    copyOf()?.focus();
    const time = Required.of(shownReply("r2")?.querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time"));
    await Wait.until(() => expect([getComputedStyle(time).opacity, getComputedStyle(time).visibility]).toEqual(["1", "visible"]));
    expect(time.getBoundingClientRect().left).toBeGreaterThan(Required.of(copyOf()).getBoundingClientRect().right);
    const framed = shownReply("r2") ?? element();
    const rows = DocsShot.rowOf(framed).closest<HTMLElement>(".nol-virtual-list-rows");
    expect(rows, "the list rows the docs shot frames").not.toBeNull();
    await DocsShot.takeAsync("messages-footer-time", rows ?? framed, true);
  });
});
