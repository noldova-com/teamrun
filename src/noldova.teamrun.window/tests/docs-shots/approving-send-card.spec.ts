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
  Approval,
  ApprovalKind,
  ApprovalOption,
  ApprovalOutcome,
  ApprovalScope,
  ApprovalStatus,
  DetailKind,
  Message,
  MessageAuthor,
  MessageStatus,
  MethodName,
  ObservedSettings,
  PermissionDetail,
  PermissionDetailKind,
  PermissionPayload,
  PermissionRisk,
  Provenance,
  ProviderKind,
  RequestedSettings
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
import { Resources } from "../../src/resources";

describe("the approving page's send card docs shot", () => {
  const title = "Send a message to the chat \"Parser fixes\"";
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Ask Bob to check the parser fix.")], null, SampleData.timestamp, null, SampleData.timestamp);
  const waiting = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.AwaitingApproval, [],
    new Provenance("a1", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, null), "s1", false),
    SampleData.timestamp, SampleData.timestamp, null);
  const payload = new PermissionPayload("teamrun", "c2", PermissionRisk.Medium, [
    new PermissionDetail("Chat", PermissionDetailKind.Text, "Parser fixes"),
    new PermissionDetail("Starts", PermissionDetailKind.Text, "Bob"),
    new PermissionDetail("Runs on", PermissionDetailKind.Text, "Bob: Personal · Claude Code, Accept edits"),
    new PermissionDetail("Folder", PermissionDetailKind.Code, "/Users/Shared/trail-notes"),
    new PermissionDetail("Message", PermissionDetailKind.AgentText, "@Bob please check the parser fix on the release branch.")
  ]);
  const card = new Approval("ap1", "m2", ApprovalKind.Permission, "teamrun.sendMessage", title, payload.toJson(), [
    new ApprovalOption("allowOnce", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
    new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)
  ], ApprovalStatus.Pending, null, SampleData.timestamp, null);
  const clock = new FakeClock(Date.parse(SampleData.timestamp) + 12_000);
  const claude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [claude.toJson()])
      .answer(MethodName.ApprovalList, () => [card.toJson()])
      .answer(MethodName.ApprovalListPending, () => [card.toJson()])
      .answer(MethodName.MessageListOpen, () => [waiting.toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page([asked, waiting], false, false).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, true);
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
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a Send a message to the chat card with the chat, who it starts, where Bob runs, the folder and the message, in light and dark", async () => {
    const shownCard = (): HTMLElement | null => {
      fixture.detectChanges();
      return element().querySelector<HTMLElement>("nol-permission-card");
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(store.pendingApprovals().map(t => t.id)).toEqual(["ap1"]));
    await Wait.until(() => expect(shownCard()?.textContent).toContain(title), MarkdownWait.coldImport);
    await Wait.until(() => expect(shownCard()?.textContent).toContain("@Bob please check the parser fix"), MarkdownWait.coldImport);
    const framed = shownCard();
    expect(framed).not.toBeNull();
    if (!Object.isNull(framed)) {
      framed.scrollIntoView({ block: "end" });
      await DocsShot.takeAsync("approving-send-card", framed);
    }
  });
});
