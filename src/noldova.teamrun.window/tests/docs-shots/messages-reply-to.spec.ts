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
import { SendSteps } from "../fixtures/send-steps.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shot of a message sent to another chat and the reply folded to it", () => {
  const at = SampleData.timestamp;
  const bob = new MessageSender("org-bob", "bob", "Bob");
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Is the Ridge loop open again? I need it for Saturday's group.")], null, at, null, at);
  const sent = "@Bob the Ridge loop is closed until Friday; I put the detour in the trail notes.";
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [
    SampleData.detail(0, DetailKind.Text, "I'll check the closures and tell Bob."),
    SendSteps.call(1, "teamrun_send_message", { chat_id: "org-bob", text: sent }),
    SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("org-bob", [], ["Bob"]).toJson())),
    new MessageDetail(3, DetailKind.Text, "It's closed until Friday; take the detour by the lake on Saturday.", { replyTo: bob.toJson() }, at)
  ], SampleData.provenance, at, at, at, [], "builder", "Builder");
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
      .answer(MethodName.MessagePage, () => SampleData.page([asked, replied], false, false).toJson());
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

  it("shows the message sent to Bob as a folded step and Reply to Bob · Operations folded beneath the reply's text, in light and dark", async () => {
    const reply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
      .find(t => t.getAttribute("data-message-id") === "r1");
    const texts = (selector: string): readonly string[] => {
      fixture.detectChanges();
      return [...reply()?.querySelectorAll(selector) ?? []].map(t => t.textContent?.trim() ?? "");
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(texts(".activity-toggle")).toHaveLength(1), MarkdownWait.coldImport);
    Required.of(reply()?.querySelector<HTMLButtonElement>(".activity-toggle")).click();
    await Wait.until(() => expect([texts(".run-toggle .run-text, .run-note").length, texts(".sent-toggle")]).toEqual([1, ["Reply to Bob"]]),
      MarkdownWait.coldImport);
    await Wait.until(() => expect(texts(".sent-chat")).toEqual(["· Operations"]), MarkdownWait.coldImport);
    expect(texts(".run-toggle .run-text, .run-note")[0]).toMatch(/^To Bob · /u);
    expect(reply()?.querySelector("nol-teamrun-activity-block")).toBeNull();
    expect(reply()?.querySelector(".sent-text")).toBeNull();
    const framed = reply();
    expect(framed).toBeDefined();
    if (!Object.isUndefined(framed))
      await DocsShot.takeAsync("messages-reply-to", DocsShot.rowOf(framed), true);
  });
});
