/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { page } from "vitest/browser";
import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentContent,
  Chat,
  ChatListParams,
  DataFolder,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  Teammate
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DensePicture } from "../fixtures/dense-picture.fixture";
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

describe("the messages page's docs shot of a screenshot at its real size", () => {
  const at = SampleData.timestamp;
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Show me the new visitors card.")], null, at, null, at);
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [
    SampleData.detail(0, DetailKind.Text, "The visitors card now names the busiest day, in the same size as the rest of the page:"
      + "\n\n![Visitors card](/data/scratch/c1/visitors.png)\n\nThe numbers come from the trail counters.")
  ], SampleData.provenance, at, at, at, [], "builder", "Builder");
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t"),
    new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;
  let element: HTMLElement;

  beforeEach(async () => {
    await page.viewport(1900, 1700);
    DocsShot.showColumn();
    const canvas = DensePicture.canvas(800, 300);
    const pen = Required.of(canvas.getContext("2d"));
    const family = getComputedStyle(document.body).fontFamily;
    pen.fillStyle = "#f4f6fa";
    pen.fillRect(0, 0, 800, 300);
    pen.fillStyle = "#ffffff";
    pen.fillRect(24, 24, 752, 252);
    pen.fillStyle = "#1f2430";
    pen.font = `600 28px ${family}`;
    pen.fillText("Visitors this week", 56, 80);
    pen.font = `28px ${family}`;
    pen.fillText("North trail", 56, 144);
    pen.fillText("South trail", 56, 196);
    pen.fillText("Busiest day: Saturday", 56, 248);
    pen.fillStyle = "#3b6fd4";
    pen.fillRect(260, 120, 440, 28);
    pen.fillRect(260, 172, 300, 28);
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()]
        : [OrganizationChats.bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.DataFolderRead, () => new DataFolder("/data", "/data/teamrun.sqlite", "/home/ada").toJson())
      .answer(MethodName.WrittenImageRead, () => new AttachmentContent("visitors.png", "image/png", 4, DensePicture.png(canvas, 144)).toJson())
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
    element = fixture.debugElement.nativeElement;
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Trail notes");
    element.style.width = "640px";
    element.style.height = "640px";
    element.style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a screenshot of twice the density with its text as large as the chat's own, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(1);
    }, MarkdownWait.coldImport);
    const reply = Required.of([...element.querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1));
    reply.scrollIntoView({ block: "end" });

    await DocsShot.takeAsync("messages-picture-density", DocsShot.rowOf(reply));
  });
});
