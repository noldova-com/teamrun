/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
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
  MessageDetail,
  MessageSender,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../fixtures/organization-chats.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shot of replies that failed or were stopped", () => {
  const at = SampleData.timestamp;
  const agent = "The work you sent to chat \"Organization · Bob\" (org-bob) has ended.";
  const stopped = ["Read the trail logs", "Check the lake", "Is the loop open?"].map((text, index) => ({
    name: "Bob", status: MessageStatus.Cancelled, text: null, ending: "was stopped by the person", stop: "s1", stoppedBy: null, asked: `@Bob ${text}`,
    ...index === 0 ? {} : { unread: true }
  }));
  const failed = { name: "Alice", status: MessageStatus.Failed, text: null, ending: "failed: Out of disk", reason: "Out of disk", asked: "@Alice Draw the map" };
  const replies = { wakeChatId: "org-bob", wakeReplies: [failed, ...stopped] };
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Ask Alice and Bob to finish this week's trail report.")], null, at, null, at);
  const wake = new Message("w1", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, agent, { source: "chatWake", wakeId: "w1-wake", wakeSourceMessageId: "q0", wakeReplyId: "r2", ...replies }, at)],
    null, at, null, at, [], null, null, [], new MessageSender("org-bob", "bob", "Bob"));
  const thanked = new Message("r2", "c1", 2, MessageAuthor.Provider, "w1", MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "Received a message from \"Organization · Bob\".", { source: "wakeReceived", ...replies }, at),
      SampleData.detail(1, DetailKind.Text, "I'll free some space for Alice and ask Bob again.")], SampleData.provenance, at, at, at, [],
    "builder", "Builder");
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t"),
    new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()]
        : [OrganizationChats.bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, wake, thanked], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Trail notes");
    Object.assign(element().style, { width: "426px", height: "640px", zoom: "2", background: "var(--nol-panel)" });
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the line opened to a row that says why Alice's reply failed and one row for Bob's three stopped replies, opened to their messages, in light and dark", async () => {
    const texts = (selector: string): readonly string[] => {
      fixture.detectChanges();
      return [...element().querySelectorAll(selector)].map(t => t.textContent?.trim() ?? String.empty);
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().textContent ?? "").toContain("ask Bob again."), MarkdownWait.coldImport);
    await Wait.until(() => expect(texts(".work-open").length).toBe(1), MarkdownWait.coldImport);
    Required.of(element().querySelector<HTMLElement>(".work-open")).click();
    await Wait.until(() => expect(texts(".work-entry button.work-row").length).toBe(2), MarkdownWait.coldImport);
    Required.of([...element().querySelectorAll<HTMLElement>(".work-entry button.work-row")].at(-1)).click();
    await Wait.until(() => expect(texts(".work-entry li").length).toBe(3), MarkdownWait.coldImport);
    const [first, last] = texts(".work-entry");
    expect(first).toContain("Failed: Out of disk");
    expect(last).toContain("3 replies stopped by you");
    expect(texts(".work-entry li").map(t => t.endsWith("(not read)"))).toEqual([false, true, true]);
    await DocsShot.takeAsync("messages-reply-unfinished", Required.of(element().querySelector<HTMLElement>(".nol-virtual-list-rows")));
  });
});
