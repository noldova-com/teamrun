/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  Chat,
  ChatListParams,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Provenance,
  ProviderKind,
  RequestedSettings,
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

describe("A request that says nothing of what it will do, on the Following and approving page", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const at = SampleData.timestamp;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const user = (text: string): Message => new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)],
    null, at, null, at);
  const rowWith = (selector: string): HTMLElement => {
    const part = element().querySelector<HTMLElement>(selector);
    if (Object.isNull(part))
      throw new Error(`${selector} is missing.`);
    return DocsShot.rowOf(part);
  };
  const render = async (messages: readonly Message[], approvals: readonly Approval[], selector: string): Promise<void> => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [new Chat("c1", "p1", "Release notes", at, at).toJson()] : [])
      .answer(MethodName.ApprovalList, () => approvals.map(t => t.toJson()))
      .answer(MethodName.TeammateList, () => [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t").toJson()])
      .answer(MethodName.ProviderKindList, () => [new ProviderKind("grok", "Grok", true).toJson()])
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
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
    fixture.componentRef.setInput("title", "Release notes");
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
      expect(element().querySelector(selector)).not.toBeNull();
    }, MarkdownWait.coldImport);
  };

  beforeEach(() => page.viewport(1200, 1500));

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("says that Grok didn't say what it will do when its request has no input and no changes", async () => {
    const grok = new Provenance("a1", new RequestedSettings("grok", "grok-4", null), new ObservedSettings("grok", "grok-4", null, "1.0"), "s1", false);
    const waiting = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.AwaitingApproval, [], grok, at, at, null, [], "builder", "Builder");
    const options = [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)];
    const approval = new Approval("ap1", "m2", ApprovalKind.Tool, "edit", "Write release-notes.md",
      { sessionId: "s1", toolCall: { toolCallId: "call_7", title: "Write release-notes.md", kind: "edit" } }, options, ApprovalStatus.Pending, null, at, null);
    await render([user("Write the release notes."), waiting], [approval], "nol-permission-card");

    const framed = rowWith("nol-permission-card");
    expect(framed.querySelector(".nol-permission-card-description")?.textContent).toContain("Grok didn't say what it will do");
    expect(Array.from(framed.querySelectorAll("button"), t => t.textContent.trim())).toContain("Allow");
    await DocsShot.takeAsync("approving-unsaid-request", framed, true);
  });
});
