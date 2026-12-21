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
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { SendSteps } from "../fixtures/send-steps.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shot of a reply whose failed send a later step fixed", () => {
  const at = SampleData.timestamp;
  const chat = new Chat("c1", "p1", "Release notes", at, at);
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Ask Theo to check the release notes.")], null, at, null, at);
  const reply = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [
    SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "@Theo please check the release notes.", wake: "soon" }),
    new MessageDetail(1, DetailKind.Note, "The input didn't fit the tool's schema: wake isn't a known field.", { toolUseId: "tu-0", isError: true }, at),
    SendSteps.call(2, "teamrun_send_message", { chat_id: "c2", text: "@Theo please check the release notes before noon." }),
    SendSteps.answer(3, 2, JSON.stringify(SendSteps.result("c2", ["Theo"], ["Theo"]).toJson())),
    SampleData.detail(4, DetailKind.Text, "I asked Theo to check the release notes.")
  ], SampleData.provenance, at, at, at, [], "mira", "Mira");
  const teammates = [new Teammate("theo", "Theo", null, "a1", Harness.Provider, null, null, "t", "t"),
    new Teammate("mira", "Mira", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()] : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, reply], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    Object.assign(element().style, { width: "426px", height: "900px", zoom: "2" });
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows Mira's reply with its steps open, the failed send to Theo above the send that reached Theo, and no error above its text, in light and dark", async () => {
    const row = (): HTMLElement | null => element().querySelector<HTMLElement>("nol-teamrun-history-message[data-message-id=r1]");
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(row()?.querySelector(".activity-toggle")).toBeTruthy(), MarkdownWait.coldImport);
    const framed = Required.of(row());
    Required.of(framed.querySelector<HTMLElement>(".activity-toggle")).click();
    fixture.detectChanges();
    await Wait.until(() => expect(framed.querySelector(".run-toggle")).toBeTruthy(), MarkdownWait.coldImport);
    Required.of(framed.querySelector<HTMLElement>(".run-toggle")).click();
    fixture.detectChanges();
    await Wait.until(() => expect([...framed.querySelectorAll(".call-title")].map(t => t.textContent).join(" ")).toContain("Couldn't send a message"),
      MarkdownWait.coldImport);
    const shot = DocsShot.rowOf(framed);
    shot.style.background = "var(--nol-panel)";

    expect(framed.querySelectorAll(".reply-error-text")).toHaveLength(0);
    await DocsShot.takeAsync("messages-send-fixed", shot, true);
  });
});
