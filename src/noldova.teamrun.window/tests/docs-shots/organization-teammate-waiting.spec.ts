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
import { OrganizationChats } from "../fixtures/organization-chats.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the organization messages page's docs shot of a manager's chat that says a report waits for the person", () => {
  const at = SampleData.timestamp;
  const note = new Message("n1", "org-alice", 0, MessageAuthor.TeamRun, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Note, "Bob waits for the person's answer.", { source: "wentAhead", chatId: "org-bob", messageId: "r1", teammateName: "Bob" }, at)],
    null, at, null, at);
  const ask = new Approval("ap1", "r1", ApprovalKind.Command, "exec", "npm run dev", null,
    [new ApprovalOption("yes", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)], ApprovalStatus.Pending, null, at, null, [], null, true);
  const teammates = [new Teammate("bob", "Bob", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? []
        : [OrganizationChats.bob, OrganizationChats.alice].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.ApprovalListPending, () => [ask.toJson()])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([note], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "org-alice");
    fixture.componentRef.setInput("title", OrganizationChats.alice.title);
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

  it("shows that Bob is waiting for the person's answer, with the chat to open and the request to answer, in light and dark", async () => {
    const line = (): HTMLElement | null => {
      fixture.detectChanges();
      return element().querySelector<HTMLElement>("nol-teamrun-waiting-line");
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("org-alice"));
    await Wait.until(() => expect(line()?.querySelector(".nol-teamrun-waiting-name")?.textContent).toBe("Bob"));
    await Wait.until(() => expect(line()?.querySelector("button")?.textContent).toBe("Organization · Bob"));
    await Wait.until(() => expect([...line()?.querySelectorAll(".nol-teamrun-answer-buttons button") ?? []].map(t => t.textContent.trim()))
      .toEqual(["Allow", "Deny"]));
    await DocsShot.takeAsync("organization-teammate-waiting", DocsShot.rowOf(Required.of(line())));
  });
});
