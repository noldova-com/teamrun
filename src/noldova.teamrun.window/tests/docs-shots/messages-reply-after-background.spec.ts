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
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shot of a reply that came back after background work", () => {
  const at = SampleData.timestamp;
  const found = "My search agent finished: the trail logs hold **3 trails** this week, **12.4 km** in all, and the Ridge loop is closed until Friday.";
  const agent = "The work you sent to chat \"Second\" (c2) has ended.\n\n@Bob replied (message n9):\n" + found;
  const replies = { wakeChatId: "c2", wakeReplies: [{ name: "Bob", status: MessageStatus.Completed, text: found }] };
  const chats = [new Chat("c1", "p1", "Trail notes", at, at), new Chat("c2", "p1", "Second", at, at)];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Ask Bob in Second to have his search agent go through this week's trail logs.")], null, at, null, at);
  const wake = new Message("w1", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, agent, { source: "chatWake", wakeId: "w1-wake", wakeSourceMessageId: "q0", wakeReplyId: "r2", ...replies }, at)],
    null, at, null, at, [], null, null, [], new MessageSender("c2", "bob", "Bob"));
  const thanked = new Message("r2", "c1", 2, MessageAuthor.Provider, "w1", MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "Received a message from \"Second\".", { source: "wakeReceived", ...replies }, at),
      SampleData.detail(1, DetailKind.Text, "Thanks, Bob. I'll add the closure to the notes.")], SampleData.provenance, at, at, at, [],
    "builder", "Builder");
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t"),
    new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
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
    element().style.width = "478px";
    element().style.height = "640px";
    element().style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows Bob's reply from Second, with the reply tag and the chevron, bringing what his search agent found, in light and dark", async () => {
    const reply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
      .find(t => t.getAttribute("data-message-id") === "w1");
    const shownIn = (selector: string): string | null => {
      fixture.detectChanges();
      return reply()?.querySelector(selector)?.textContent?.trim() ?? null;
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(3), MarkdownWait.coldImport);
    await Wait.until(() => expect(shownIn(".sender-place")).toBe("from Second"), MarkdownWait.coldImport);
    await Wait.until(() => expect(reply()?.querySelector(".sender-fold")).not.toBeNull(), MarkdownWait.coldImport);
    reply()?.querySelector<HTMLButtonElement>(".sender-fold")?.click();
    await Wait.until(() => expect(shownIn(".sent-text") ?? "").toContain("Ridge loop"), MarkdownWait.coldImport);
    expect(shownIn(".reply-tag")).toBe("reply");
    reply()?.scrollIntoView({ block: "end" });
    const framed = reply();
    expect(framed).toBeDefined();
    if (!Object.isUndefined(framed))
      await DocsShot.takeAsync("messages-reply-after-background", framed);
  });
});
