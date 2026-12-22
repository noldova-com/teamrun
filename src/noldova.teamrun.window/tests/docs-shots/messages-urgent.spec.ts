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
import { OrganizationChats } from "../fixtures/organization-chats.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("the messages page's docs shot of an urgent message from another chat that the running reply read", () => {
  const at = SampleData.timestamp;
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const later = new Date(Date.parse(at) + 8_000).toISOString();
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Update the trail notes for Saturday.")], null, at, null, at);
  const urgent = new Message("q1", "c1", 2, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, "Stop: the Ridge loop stays closed on Saturday. Leave it out.", { urgent: true, steeredInto: "r1" }, later)], null, later, null,
    later, [], null, null, [], new MessageSender("org-bob", "bob", "Bob"));
  const waited = new Message("r2", "c1", 3, MessageAuthor.Provider, "q1", MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "The running reply read this message.", { readBy: "r1" }, later)], SampleData.provenance, later, null, later, [], "builder",
    "Builder");
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Running, [
    new MessageDetail(0, DetailKind.Text, "I'll add the Ridge loop and the lake detour.", null, at),
    new MessageDetail(1, DetailKind.Text, "Understood: I'll leave the Ridge loop out and add only the lake detour.", null, new Date(Date.parse(later) + 2_000).toISOString())
  ], SampleData.provenance, at, at, null, [], "builder", "Builder");
  const teammates = ["Builder", "Bob"].map(t => new Teammate(t.toLowerCase(), t, null, "a1", Harness.Provider, null, null, "t", "t"));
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
      .answer(MethodName.MessagePage, () => SampleData.page([asked, replied, urgent, waited], false, false).toJson());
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
    element().style.width = "426px";
    element().style.height = "420px";
    element().style.zoom = "2";
    element().style.backgroundColor = "var(--nol-panel)";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows Bob's message with Urgent where Builder's running reply read it, between the parts written before and after it, in light and dark", async () => {
    const reply = (): HTMLElement | undefined => {
      fixture.detectChanges();
      return [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].find(t => t.getAttribute("data-message-id") === "r1");
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(reply()?.textContent).toContain("Understood: I'll leave the Ridge loop out"), MarkdownWait.coldImport);
    const shownIn = (selector: string): string | undefined => reply()?.querySelector(`.steered-message ${selector}`)?.textContent?.trim();
    await Wait.until(() => expect(shownIn(".urgent-chip")).toBe(Resources.urgentChip));
    expect(reply()?.querySelector(".steered-message")?.textContent).toContain("Stop: the Ridge loop stays closed on Saturday.");
    expect(reply()?.querySelector(".steered-message")?.textContent).toContain("Bob");
    await DocsShot.takeAsync("messages-urgent", DocsShot.rowOf(Required.of(reply())), true);
  });
});
