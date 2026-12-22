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
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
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
import { Resources } from "../../src/resources";

describe("the messages page's docs shot of a command a steered message moved to the background", () => {
  const at = SampleData.timestamp;
  const chat = new Chat("c1", "p1", "Trail notes", at, at);
  const later = new Date(Date.parse(at) + 8_000).toISOString();
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Check every link in the trail notes.")], null, at, null, at);
  const steered = new Message("q1", "c1", 2, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, "Leave out the archived notes.", { steeredInto: "r1" }, later)], null, later, null, later);
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Running, [
    new MessageDetail(0, DetailKind.Command, "npm run links", { tool: "Bash", toolUseId: "tu-1", command: "npm run links", title: "Check the links" }, at),
    new MessageDetail(1, DetailKind.Note, "Moved to the background", { toolUseId: "tu-1", isError: false, detached: true }, later),
    new MessageDetail(2, DetailKind.Text, "I'll leave them out of the report.", null, new Date(Date.parse(later) + 2_000).toISOString())
  ], SampleData.provenance, at, at, null, [], "builder", "Builder");
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const isWhole = (row: HTMLElement): boolean => {
    const box = row.getBoundingClientRect();
    const view = Required.of(row.closest<HTMLElement>(".nol-virtual-list-viewport")).getBoundingClientRect();
    return box.height > 0 && box.top >= view.top && box.bottom <= view.bottom;
  };

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [chat.toJson()] : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, replied, steered], false, false).toJson());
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
    element().style.width = "426px";
    element().style.height = "600px";
    element().style.zoom = "2";
    element().style.backgroundColor = "var(--nol-panel)";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("says the command moved to the background and still runs, above the message that moved it, in light and dark", async () => {
    const reply = (): HTMLElement | undefined => {
      fixture.detectChanges();
      return [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].find(t => t.getAttribute("data-message-id") === "r1");
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(reply()?.textContent).toContain("I'll leave them out of the report."), MarkdownWait.coldImport);
    Required.of(reply()?.querySelector<HTMLButtonElement>(".activity-toggle")).click();
    await Wait.until(() => expect(reply()?.textContent).toContain(Resources.stepDetachedNote));
    expect(reply()?.querySelector(".steered-message")?.textContent).toContain("Leave out the archived notes.");
    const row = DocsShot.rowOf(Required.of(reply()));
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await expect.poll(() => isWhole(row), { message: "the reply's whole row shows, with its name, before the picture" }).toBe(true);
    await DocsShot.takeAsync("messages-steer-moved", row, true);
    expect(isWhole(row), "the reply's whole row still shows after the pictures").toBe(true);
  });
});
