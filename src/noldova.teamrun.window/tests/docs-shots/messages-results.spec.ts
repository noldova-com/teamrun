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
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AttachmentContent,
  Chat,
  ChatListParams,
  DataFolder,
  DetailKind,
  Harness,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  PlanStep,
  PlanStepStatus,
  ReplyPlan,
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
import { SamplePages } from "../fixtures/sample-pages.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the messages page's docs shot of a reply's results", () => {
  const at = SampleData.timestamp;
  const detail = (sequence: number, kind: DetailKind, text: string, payload: Record<string, unknown> | null = null): MessageDetail =>
    new MessageDetail(sequence, kind, text, Object.isNull(payload) ? null : JSON.parse(JSON.stringify(payload)), at);
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const shown = SamplePages.page("pg1", "Trail visitors this week", 2, 3, SamplePages.sol, "c1");
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [detail(0, DetailKind.Text, "Compare this week's visitors on both trails.")], null, at, null, at,
    [new MessageAttachment("counter-north.csv", "text/csv", 14_336, "/data/attachments/c1/0192f3a4-7b1c-7cde-8f00-5d6e7f809a1b.csv"),
      new MessageAttachment("counter-south.csv", "text/csv", 2048, "/data/attachments/c1/0192f3a4-7b1c-7cde-8f00-5d6e7f809a1c.csv")]);
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed, [
    detail(0, DetailKind.Plan, "Compare the trails", new ReplyPlan([new PlanStep("Read both counters", PlanStepStatus.Completed, null),
      new PlanStep("Draw a chart per trail", PlanStepStatus.Completed, null), new PlanStep("Show the comparison", PlanStepStatus.Completed, null)], null).toJson()),
    detail(1, DetailKind.FileChange, "Drew the charts", { changes: [{ path: "D:\\repo\\trails\\north.png", kind: "add" },
      { path: "D:\\repo\\trails\\south.png", kind: "add" }] }),
    detail(2, DetailKind.Note, "Show a page", { tool: "mcp__teamrun__teamrun_show_page", toolUseId: "u1", input: { path: "visitors.html", title: shown.title } }),
    detail(3, DetailKind.Note, JSON.stringify(shown.toJson()), { toolUseId: "u1" }),
    detail(4, DetailKind.Text, "Both trails had more visitors than last week, the north one most on Saturday.")
  ], SampleData.provenance, at, at, at, [], "builder", "Builder");
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t"),
    new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let isShown: WritableSignal<boolean>;
  let element: HTMLElement;

  beforeEach(async () => {
    await page.viewport(1900, 1700);
    DocsShot.showColumn();
    const canvas = document.createElement("canvas");
    canvas.width = 150;
    canvas.height = 80;
    const pen = Required.of(canvas.getContext("2d"));
    pen.fillStyle = "#dfe7f5";
    pen.fillRect(0, 0, 150, 80);
    pen.fillStyle = "#3b6fd4";
    [30, 42, 38, 55, 61].forEach((t, i) => pen.fillRect(12 + i * 27, 80 - t, 18, t));
    const url = canvas.toDataURL("image/png");
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()]
        : [OrganizationChats.bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.DataFolderRead, () => new DataFolder("/data", "/data/teamrun.sqlite", "/home/ada").toJson())
      .answer(MethodName.WrittenImageRead, () => new AttachmentContent("north.png", "image/png", 4, url.slice(url.indexOf(",") + 1)).toJson())
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, replied], false, false).toJson())
      .answerModule(SamplePages.list, () => [shown.toJson()]);
    ChatDetails.register(context);
    isShown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: isShown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    element = fixture.debugElement.nativeElement;
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Trail notes");
    element.style.width = "560px";
    element.style.height = "760px";
    element.style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a message's two attached files, and a reply's plan, page and two pictures, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    isShown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll(".attached-file")).toHaveLength(2);
      expect(element.querySelectorAll("nol-teamrun-plan-card")).toHaveLength(1);
      expect(element.querySelectorAll("nol-teamrun-page-card .title")).toHaveLength(1);
      expect(element.querySelectorAll(".nol-teamrun-image-frame img")).toHaveLength(2);
    }, MarkdownWait.coldImport);
    const rows = [...element.querySelectorAll<HTMLElement>("nol-teamrun-history-message")];
    Required.of(rows.at(-1)).scrollIntoView({ block: "end" });

    await DocsShot.takeAsync("messages-results", Required.of(DocsShot.rowOf(Required.of(rows[0])).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
