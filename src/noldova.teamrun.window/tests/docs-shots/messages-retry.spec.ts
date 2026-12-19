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
  ContentClip,
  DetailKind,
  Harness,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageSender,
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

describe("the messages page's docs shot of a long message from another chat whose rest failed to load", () => {
  const at = SampleData.timestamp;
  const preview = ("The release checks are complete. Here are the results for each platform.\n\n"
    + "**Linux** passed the package and browser tests. The next section covers macOS.").padEnd(4096);
  const chats = [new Chat("c1", "p1", "Trail notes", at, at), new Chat("c2", "p1", "Second", at, at)];
  const report = new Message("s1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Text, preview, null, at, null, [new ContentClip(ContentClip.pathOf(["text"]), 300_000)])],
    null, at, null, at, [], null, null, [], new MessageSender("c2", "t1", "Code Reviewer"));
  const teammates = [new Teammate("t1", "Code Reviewer", null, "a1", Harness.Provider, null, null, "t", "t")];
  const clock = new FakeClock(Date.parse(at) + 12_000);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.MessagePage, () => SampleData.page([report], false, false).toJson())
      .fail(MethodName.MessageContentRead, "Read interrupted");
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
    element().style.height = "640px";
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

  it("shows the opened message with the first 4,096 of 300,000 characters and the Retry button, in light and dark", async () => {
    const message = (): HTMLElement | null => element().querySelector<HTMLElement>("nol-teamrun-work-line");
    const shownIn = (selector: string): string | null => {
      fixture.detectChanges();
      return message()?.querySelector(selector)?.textContent?.trim() ?? null;
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["codex", "claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(shownIn(".work-open .sent-toggle")).toBe("1 message from Code Reviewer"), MarkdownWait.coldImport);
    Required.of(message()?.querySelector<HTMLButtonElement>(".work-open")).click();
    await Wait.until(() => expect(shownIn(".work-entry .work-text")).toContain("From Code Reviewer"), MarkdownWait.coldImport);
    const entry = Required.of(message()?.querySelector<HTMLButtonElement>(".work-entry button.work-row"));
    if (entry.getAttribute("aria-expanded") === "false")
      entry.click();
    await Wait.until(() => expect(shownIn(".work-body strong")).toBe("Linux"), MarkdownWait.coldImport);
    await Wait.until(() => expect(shownIn(".clipped-retry")).toBe("Retry"), MarkdownWait.coldImport);
    expect(shownIn(".clipped-note") ?? "").toContain("4,096 of 300,000");
    await DocsShot.takeAsync("messages-retry", DocsShot.rowOf(Required.of(message())));
  });
});
