/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { DatePattern } from "@noldova/desktop.protocol";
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
import { TimeFormats, provideTimeFormats } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { FooterTimeShot } from "../fixtures/footer-time-shot.fixture";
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

describe("the messages page's docs shot of joined replies' one time on their name row", () => {
  const chats = [new Chat("c1", "p1", "Release notes", FooterTimeShot.at(0), FooterTimeShot.at(0))];
  const teammates = [new Teammate("builder", "Builder", null, "a1", Harness.Provider, null, null, "t", "t")];
  const asked = new Message("q0", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Run the release checks and tell me what fails.")], null, FooterTimeShot.at(0), null, FooterTimeShot.at(0));
  const answered = new Message("r1", "c1", 1, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "47 pages pass. The changelog link on the install page fails: it points to a page that moved.")],
    SampleData.provenance, FooterTimeShot.at(0), FooterTimeShot.at(0), FooterTimeShot.at(9), [], "builder", "Builder");
  const joined = new Message("r2", "c1", 2, MessageAuthor.Provider, "q0", MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash" }, FooterTimeShot.at(312)),
      SampleData.detail(1, DetailKind.Text, "I pointed the link to [the new page](https://example.com/changelog). All 48 pages pass now.")],
    SampleData.provenance, FooterTimeShot.at(312), FooterTimeShot.at(312), FooterTimeShot.at(325), [], "builder", "Builder");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;
  let shot: FooterTimeShot;

  beforeEach(() => {
    AppearanceFixture.apply();
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? chats.map(u => u.toJson()) : [])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.MessagePage, () => SampleData.page([asked, answered, joined], false, false).toJson());
    ChatDetails.register(context);
    shown = signal(false);
    const clock = new FakeClock(FooterTimeShot.start + 600_000);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki,
        provideTimeFormats(() => signal(new TimeFormats(t => DatePattern.format(t, Resources.defaultTimeFormat)))),
        { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    shot = new FooterTimeShot(fixture, "r1");
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Release notes");
    shot.element.style.width = "426px";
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

  it("shows the first reply's time on the name row of both, and the second one's on its left while the focus is in it, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(shot.rows().length).toBe(3), MarkdownWait.coldImport);
    await Wait.until(() => {
      fixture.detectChanges();
      expect(shot.copy()).toBeInstanceOf(HTMLElement);
      const joined = Required.of(shot.rows().find(t => t.getAttribute("data-message-id") === "r2"));
      const hidden = Required.of(joined.querySelector(".nol-message-gutter > .nol-message-time"));
      expect([joined.classList.contains("in-work-line"), joined.querySelectorAll(".nol-message-header, .nol-message-copy").length, getComputedStyle(hidden).opacity]).toEqual([false, 0, "0"]);
    }, MarkdownWait.coldImport);
    await Wait.until(() => {
      const look = getComputedStyle(shot.time());
      expect([shot.time().textContent.trim(), look.opacity, look.visibility]).toEqual([DatePattern.format(new Date(FooterTimeShot.at(0)), Resources.defaultTimeFormat), "1", "visible"]);
    });
    const name = Required.of(shot.row().querySelector(".name-work")).getBoundingClientRect();
    const time = shot.time().getBoundingClientRect();
    expect(Math.abs(time.top + time.height / 2 - (name.top + name.height / 2))).toBeLessThan(1);
    Required.of(shot.row().querySelector<HTMLButtonElement>(".activity-toggle")).click();
    const second = Required.of(shot.rows().find(t => t.getAttribute("data-message-id") === "r2"));
    await Wait.until(() => {
      fixture.detectChanges();
      expect(second.querySelectorAll(".run-toggle")).toHaveLength(1);
    }, MarkdownWait.coldImport);
    await Wait.until(() => expect(second.querySelectorAll(".nol-markdown-paragraph a")).toHaveLength(1), MarkdownWait.coldImport);
    Required.of(second.querySelector<HTMLElement>(".nol-markdown-paragraph a")).focus({ preventScroll: true });
    const own = Required.of(second.querySelector<HTMLElement>(".nol-message-gutter > .nol-message-time"));
    await Wait.until(() => expect([getComputedStyle(own).opacity, getComputedStyle(own).visibility]).toEqual(["1", "visible"]));
    expect(own.getBoundingClientRect().right).toBeLessThan(Required.of(second.querySelector(".run-toggle")).getBoundingClientRect().left);
    await DocsShot.takeAsync("messages-footer-time", Required.of(DocsShot.rowOf(shot.row()).closest<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
