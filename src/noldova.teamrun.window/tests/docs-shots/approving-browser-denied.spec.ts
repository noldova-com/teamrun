/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonObject } from "@noldova/context.json";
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
import { page } from "vitest/browser";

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
import { Resources } from "../../src/resources";

describe("A denied Browser step and the same step tried again, on the Following and approving page", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const at = SampleData.timestamp;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const click = (toolUseId: string, record: JsonObject = {}): JsonObject =>
    ({ tool: "mcp__teamrun__browser_click", toolUseId, input: { ref: "e5" }, servedTool: "browser_click", servedInput: { ref: "e5" }, ...record });
  const ran: JsonObject = {
    page: { url: "https://trails.example.com/ridge-hike", title: "Ridge hike" },
    element: { role: "button", name: "Reserve a spot", isSecret: false },
    permission: { risk: "Medium", decision: "AllowedOnce", isRemembered: false, isAsked: true }
  };

  beforeEach(async () => {
    await page.viewport(1200, 1500);
    DocsShot.showColumn();
    const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "Reserve a spot on the ridge hike.")], null, at, null, at);
    const reply = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "mcp__teamrun__browser_click", click("tu-1"), at),
        new MessageDetail(1, DetailKind.Note, "Denied by the TeamRun user.", { toolUseId: "tu-1", isError: true, denied: true }, at),
        new MessageDetail(2, DetailKind.Note, "mcp__teamrun__browser_click", click("tu-2", ran), at),
        new MessageDetail(3, DetailKind.Note, "Clicked.", { toolUseId: "tu-2", isError: false }, at),
        new MessageDetail(4, DetailKind.Text, "I reserved a spot on the ridge hike.", null, at)], SampleData.provenance, at, at, at, [], "builder", "Builder");
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id
        ? [new Chat("c1", "p1", "Ridge hike", at, at).toJson()] : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t").toJson()])
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, reply], false, false).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    ChatDetails.register(context);
    const shown = signal(false);
    const clock = new FakeClock(Date.parse(at) + 60_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Ridge hike");
    element().style.width = "426px";
    element().style.height = "1400px";
    element().style.zoom = "2";
    fixture.detectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element().querySelector(".activity-toggle")).not.toBeNull();
    }, MarkdownWait.coldImport);
  });

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows who decided each of the two steps, and the page and the button only on the one that ran", async () => {
    for (const selector of [".activity-toggle", ".run-toggle", ".nol-tool-call-toggle"])
      for (let round = 0; round < 10; round++) {
        element().querySelectorAll<HTMLButtonElement>(`${selector}[aria-expanded=false]`).forEach(t => t.click());
        fixture.detectChanges();
        await fixture.whenStable();
      }

    const titles = Array.from(element().querySelectorAll(".nol-tool-call-title"), t => t.textContent.trim());
    expect(titles).toHaveLength(2);
    expect(titles[0]).toContain("you denied it");
    expect(titles[1]).toBe("Clicked \"Reserve a spot\" · you allowed it");
    expect(Array.from(element().querySelectorAll(".step-page"), t => t.textContent.trim())).toEqual(["trails.example.com/ridge-hike"]);
    const toggle = element().querySelector<HTMLElement>(".activity-toggle");
    if (Object.isNull(toggle))
      throw new Error("The reply's steps are missing.");
    await DocsShot.takeAsync("approving-browser-denied", DocsShot.rowOf(toggle), true);
  });
});
