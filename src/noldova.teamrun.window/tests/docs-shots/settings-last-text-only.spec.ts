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
import { SampleData } from "../fixtures/sample-data.fixture";
import { SendSteps } from "../fixtures/send-steps.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("the settings page's docs shot of a reply that ended on a thought, with only replies' last texts shown", () => {
  const start = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(start + seconds * 1000).toISOString();
  const chats = [new Chat("c1", "p1", "Release notes", at(0), at(0)), new Chat("c2", "p1", "Website", at(0), at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Tell Bob in Website when the release checks pass.")], null, at(0), null, at(0));
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "@Bob the release checks pass." }),
      SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson())),
      new MessageDetail(2, DetailKind.Reasoning, "Nothing to answer here.", null, at(4))],
    SampleData.provenance, at(0), at(0), at(9), [], "builder", "Builder");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const shownReply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
    .find(t => t.getAttribute("data-message-id") === "r1");

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, replied], false, false).toJson());
    context.changeSetting(Resources.messageFooterSetting, Resources.messageFooterAlways);
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(start + 60_000);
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

  it("shows the reply's Worked for line and its To Bob line, and no thought, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(shownReply()?.querySelector(".sent-toggle")).not.toBeNull();
    }, MarkdownWait.coldImport);
    const framed = shownReply();
    expect(framed).toBeDefined();
    expect(framed?.textContent).toContain("Worked for 9s");
    expect(framed?.textContent).toContain("To Bob");
    expect(framed?.textContent).not.toContain("Nothing to answer here.");
    if (!Object.isUndefined(framed))
      await DocsShot.takeAsync("settings-last-text-only", DocsShot.rowOf(framed), true);
  });
});
