/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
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
import { CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { MarkdownWait } from "./markdown-wait.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

export class DeniedBrowserStep {
  private static readonly record: JsonObject = {
    page: { url: "https://trails.example.com/ridge-hike", title: "Ridge hike" },
    element: { role: "button", name: "Reserve a spot", isSecret: false },
    permission: { risk: "Medium", decision: "AllowedOnce", isRemembered: false, isAsked: true }
  };

  private readonly context: FakeWindowPartContext;
  private readonly fixture: ComponentFixture<ConversationComponent>;
  private readonly shown: WritableSignal<boolean>;

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<ConversationComponent>, shown: WritableSignal<boolean>) {
    this.context = context;
    this.fixture = fixture;
    this.shown = shown;
  }

  public get element(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static create(): DeniedBrowserStep {
    const at = SampleData.timestamp;
    const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "Reserve a spot on the ridge hike.")], null, at, null, at);
    const reply = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "mcp__teamrun__browser_click", DeniedBrowserStep.click("tu-1"), at),
        new MessageDetail(1, DetailKind.Note, "Denied by the TeamRun user.", { toolUseId: "tu-1", isError: true, denied: true }, at),
        new MessageDetail(2, DetailKind.Note, "mcp__teamrun__browser_click", DeniedBrowserStep.click("tu-2", DeniedBrowserStep.record), at),
        new MessageDetail(3, DetailKind.Note, "Clicked.", { toolUseId: "tu-2", isError: false }, at),
        new MessageDetail(4, DetailKind.Text, "I reserved a spot on the ridge hike.", null, at)], SampleData.provenance, at, at, at, [], "builder", "Builder");
    const context = SampleData.createContext()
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
    const fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Ridge hike");
    return new DeniedBrowserStep(context, fixture, shown);
  }

  public async showAsync(): Promise<void> {
    this.element.style.width = "426px";
    this.element.style.height = "1400px";
    this.element.style.zoom = "2";
    this.fixture.detectChanges();
    const store = ChatStoreService.of(this.context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    this.shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      this.fixture.detectChanges();
      expect(this.element.querySelector(".activity-toggle")).not.toBeNull();
    }, MarkdownWait.coldImport);
  }

  public async expandAsync(): Promise<void> {
    for (const selector of [".activity-toggle", ".run-toggle", ".nol-tool-call-toggle"])
      for (let round = 0; round < 10; round++) {
        this.element.querySelectorAll<HTMLButtonElement>(`${selector}[aria-expanded=false]`).forEach(t => t.click());
        this.fixture.detectChanges();
        await this.fixture.whenStable();
      }
  }

  public texts(selector: string): readonly string[] {
    return PartReads.texts(this.element, selector);
  }

  public release(): void {
    ChatDetails.release(this.context);
    ChatStoreService.release(this.context);
  }

  private static click(toolUseId: string, record: JsonObject = {}): JsonObject {
    return { tool: "mcp__teamrun__browser_click", toolUseId, input: { ref: "e5" }, servedTool: "browser_click", servedInput: { ref: "e5" }, ...record };
  }
}
