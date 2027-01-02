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
import { Chat, ChatListParams, DetailKind, Message, MessageAuthor, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent with the first teammate's form", () => {
  const messages = Array.from({ length: 12 }, (_, t) => new Message(`m${String(t)}`, "c1", t, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, `Message ${String(t)}`)], null, SampleData.timestamp, null, SampleData.timestamp));
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const part = (selector: string): HTMLElement => Required.of(element().querySelector<HTMLElement>(selector));
  const shows = (selector: string): boolean => part(selector).checkVisibility({ visibilityProperty: true });
  const showChat = async (width: number, height: number): Promise<void> => {
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "New chat");
    Object.assign(element().style, { width: `${width}px`, height: `${height}px` });
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-start-chatting")).not.toBeNull());
    await fixture.whenStable();
  };
  const show = async (width: number, height: number): Promise<void> => {
    await showChat(width, height);
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-history-open-folder")).not.toBeNull());
  };
  const wordsOf = (id: string): HTMLElement => part(`nol-teamrun-history-message[data-message-id="${id}"] .nol-message-content`);
  const expectInView = (id: string): void => {
    const words = wordsOf(id).getBoundingClientRect();
    const view = part(".nol-virtual-list-viewport").getBoundingClientRect();
    expect(words.height).toBeGreaterThan(0);
    expect(words.top).toBeGreaterThanOrEqual(Math.max(view.top, part(".history").getBoundingClientRect().top));
    expect(words.bottom).toBeLessThanOrEqual(view.bottom);
  };

  beforeEach(() => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext()
      .answer(MethodName.TeammateList, () => [])
      .answer(MethodName.ChatListMembers, () => [])
      .answer(MethodName.ProjectList, () => [])
      .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId)
        ? [new Chat("c1", null, "New chat", SampleData.timestamp, SampleData.timestamp).toJson()] : [])
      .answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson());
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, CodeHighlightingFixture.sharedShiki] });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it.each([
    ["the window's first size on a 1280x800 screen", 478, 533, false],
    ["the smallest window", 478, 300, false],
    ["a maximized window on a 1280x800 screen", 478, 617, true],
    ["a narrow chat whose form takes more lines", 300, 620, true],
    ["a large window", 900, 900, true]
  ] as const)("keeps the empty chat's text and button off the form in %s", async (_, width, height, isShown) => {
    await show(width, height);
    const bounds = element().getBoundingClientRect();
    const folder = part(".nol-teamrun-history-open-folder").getBoundingClientRect();
    const form = part(".nol-teamrun-composer-first").getBoundingClientRect();
    const card = part(".nol-teamrun-composer-card").getBoundingClientRect();

    expect([shows(".nol-teamrun-history-empty-text"), shows(".nol-teamrun-history-open-folder")]).toEqual([isShown, isShown]);
    if (isShown)
      expect(folder.bottom).toBeLessThanOrEqual(form.top);
    expect(form.top).toBeGreaterThanOrEqual(part("nol-teamrun-conversation-members").getBoundingClientRect().bottom);
    expect(card.top).toBeGreaterThanOrEqual(form.bottom);
    expect(card.bottom).toBeLessThanOrEqual(bounds.bottom);
  });

  it.each([
    ["the window's first size on a 1280x800 screen", 533, 0],
    ["the smallest window", 300, 0],
    ["a large window", 900, 0],
    ["the window's first size on a 1280x800 screen with a request waiting", 533, 1],
    ["the smallest window with a request waiting", 300, 1],
    ["a large window with a request waiting", 900, 1]
  ] as const)(
    "keeps a chat's messages in view and in reach over the form in %s", async (_, height, requests) => {
      context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson())
        .answer(MethodName.ApprovalList, () => [SampleData.approval.toJson()].slice(0, requests));
      await showChat(478, height);
      await Wait.until(() => {
        const list = part(".nol-virtual-list-viewport");
        const lines = [...element().querySelectorAll("nol-teamrun-request-out-of-sight > .card:not(.unplaced)")].map(t => t.getBoundingClientRect());
        expect(lines.map(t => t.top >= list.getBoundingClientRect().bottom - 1)).toEqual(Array.from({ length: requests }, () => true));
        expect(list.scrollHeight - list.clientHeight - list.scrollTop).toBeLessThanOrEqual(1);
        expectInView("m11");
      });
      const viewport = part(".nol-virtual-list-viewport");
      const view = viewport.getBoundingClientRect();
      const form = part(".nol-teamrun-composer-first").getBoundingClientRect();

      expect([viewport.checkVisibility({ visibilityProperty: true }), view.bottom <= form.top + 1, form.height > 0]).toEqual([true, true, true]);
      expect(part(".nol-teamrun-composer-card").getBoundingClientRect().bottom).toBeLessThanOrEqual(element().getBoundingClientRect().bottom);

      viewport.dispatchEvent(new WheelEvent("wheel"));
      viewport.scrollTop = 0;
      await Wait.until(() => {
        wordsOf("m0").scrollIntoView({ block: "center" });
        expectInView("m0");
      });
    });

  it("shows the empty chat's text and button again in a short chat once the form is closed", async () => {
    await show(478, 533);
    part(".nol-teamrun-not-now").click();
    await Wait.until(() => expect(element().querySelector("nol-teamrun-first-teammate")).toBeNull());

    expect([shows(".nol-teamrun-history-empty-text"), shows(".nol-teamrun-history-open-folder")]).toEqual([true, true]);
    expect(part(".nol-teamrun-history-open-folder").textContent?.trim()).toBe(Resources.openFolderLabel);
    expect(part(".nol-teamrun-history-open-folder").getBoundingClientRect().bottom).toBeLessThanOrEqual(part(".nol-teamrun-composer-card").getBoundingClientRect().top);
  });
});
