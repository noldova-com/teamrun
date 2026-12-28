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
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";

describe("the sustain page's docs shot of a reply that went on with another account", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1000).toISOString();
  const chats = [new Chat("c1", "p1", "Release notes", at(0), at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Run the release checks and tell me what fails.")], null, at(0), null, at(0));
  const command = (sequence: number, line: string, seconds: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, line, { tool: "Bash", toolUseId: `b${seconds}` }, at(seconds));
  const reply = (id: string, sequence: number, status: MessageStatus, details: readonly MessageDetail[], start: number, end: number): Message =>
    new Message(id, "c1", sequence, MessageAuthor.Provider, "q0", status, details, SampleData.provenance, at(start), at(start), at(end), [], "builder", "Builder");
  const moved = reply("r1", 1, MessageStatus.Moved, [command(0, "> npm run release:check\nChecking 47 pages", 4),
    new MessageDetail(1, DetailKind.Text, "The pages are fine. I check the links next.", null, at(60))], 0, 90);
  const continued = reply("r2", 2, MessageStatus.Completed, [
    new MessageDetail(0, DetailKind.Note, "Monday is full, Builder goes on with Tuesday", { source: "sustain", full: "Monday", resetsAt: at(9_000),
      session: "The same session goes on there." }, at(91)),
    command(1, "> npm run links:check\n1 broken link", 95),
    new MessageDetail(2, DetailKind.Text, "One link is broken: the install page points to a page that was renamed.", null, at(140))], 91, 142);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shownReply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === "r2");

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, moved, continued], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 200_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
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

  it("shows the reply under one name with its line opened to the reset and the session, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(shownReply()?.querySelector(".sustain-handover-toggle")).toBeInstanceOf(HTMLElement);
    }, MarkdownWait.coldImport);
    Required.of(shownReply()?.querySelector<HTMLElement>(".sustain-handover-toggle")).click();
    await Wait.until(() => {
      fixture.detectChanges();
      expect(element().querySelectorAll(".sustain-about")).toHaveLength(2);
    });
    expect(element().querySelectorAll(".nol-message-author")).toHaveLength(1);
    await DocsShot.takeAsync("sustain-moved", Required.of(DocsShot.rowOf(shownReply() ?? element()).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
