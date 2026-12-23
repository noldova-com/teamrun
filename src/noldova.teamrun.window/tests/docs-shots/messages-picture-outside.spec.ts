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

describe("the messages page's docs shot of a reply's pictures", () => {
  const at = SampleData.timestamp;
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "How did the visitor numbers change this week?")], null, at, null, at);
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [
    SampleData.detail(0, DetailKind.Text, "Visitors rose on both trails:\n\n![Visitors](/data/scratch/c1/visitors.png)\n\nThe parking lot filled by nine:"
      + "\n\n![Parking](/tmp/parking.png)")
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
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 90;
    const pen = Required.of(canvas.getContext("2d"));
    pen.fillStyle = "#dfe7f5";
    pen.fillRect(0, 0, 220, 90);
    pen.fillStyle = "#3b6fd4";
    [30, 42, 38, 55, 61, 74, 80].forEach((t, i) => pen.fillRect(12 + i * 29, 90 - t, 18, t));
    const url = canvas.toDataURL("image/png");
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()]
        : [OrganizationChats.bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.DataFolderRead, () => new DataFolder("/data", "/data/teamrun.sqlite", "/home/ada").toJson())
      .answer(MethodName.WrittenImageRead, () => new AttachmentContent("visitors.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson())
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
    element.style.width = "426px";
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

  it("shows a picture from the chat's scratch folder and the line for one outside its folders, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll(".image-outside")).toHaveLength(1);
      expect(element.querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(1);
    }, MarkdownWait.coldImport);
    const reply = Required.of([...element.querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1));
    reply.scrollIntoView({ block: "end" });

    await DocsShot.takeAsync("messages-picture-outside", DocsShot.rowOf(reply));
  });
});
