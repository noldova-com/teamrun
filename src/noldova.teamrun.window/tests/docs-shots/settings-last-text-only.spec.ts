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
import { FooterTimeShot } from "../fixtures/footer-time-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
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
  const chats = [new Chat("c1", "p1", "Release notes", FooterTimeShot.at(0), FooterTimeShot.at(0)),
    new Chat("c2", "p1", "Website", FooterTimeShot.at(0), FooterTimeShot.at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Tell Bob in Website when the release checks pass.")],
    null, FooterTimeShot.at(0), null, FooterTimeShot.at(0));
  const replied = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: "@Bob the release checks pass." }),
      SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson())),
      new MessageDetail(2, DetailKind.Reasoning, "Nothing to answer here.", null, FooterTimeShot.at(4))],
    SampleData.provenance, FooterTimeShot.at(0), FooterTimeShot.at(0), FooterTimeShot.at(9), [], "builder", "Builder");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;
  let shot: FooterTimeShot;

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
    const clock = new FakeClock(FooterTimeShot.start + 60_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    shot = new FooterTimeShot(fixture, "r1");
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    shot.element.style.width = "540px";
    shot.element.style.height = "640px";
    shot.element.style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the reply's Worked for line with the message it sent to Bob, and no thought, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(shot.rows().length).toBe(2), MarkdownWait.coldImport);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(shot.row().querySelector(".activity-toggle .name-text")?.textContent).toBe("Worked for 9s · 1 message to Bob");
    }, MarkdownWait.coldImport);
    const framed = shot.row();
    expect(framed.textContent).toContain("Worked for 9s");
    expect(framed.textContent).toContain("1 message to Bob");
    expect(framed.textContent).not.toContain("Nothing to answer here.");
    await DocsShot.takeAsync("settings-last-text-only", Required.of(DocsShot.rowOf(framed).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
