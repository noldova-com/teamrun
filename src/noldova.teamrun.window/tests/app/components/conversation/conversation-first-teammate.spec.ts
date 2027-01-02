/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, Chat, ChatListParams, DetailKind, EventName, Message, MessageAuthor, MessageStatus, MethodName
} from "@noldova/teamrun.protocol";
import { ThemeMode, VirtualListComponent } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent with the first teammate's form", () => {
  const replies: readonly number[] = [2, 11];
  const messages = Array.from({ length: 12 }, (_, t) => {
    const [id, words] = [`m${String(t)}`, [SampleData.detail(0, DetailKind.Text, `Message ${String(t)}`)]];
    return replies.includes(t) ? new Message(id, "c1", t, MessageAuthor.Provider, `m${String(t - 1)}`, MessageStatus.Completed, words, SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, [], "alice", "Alice")
      : new Message(id, "c1", t, MessageAuthor.User, null, MessageStatus.Completed, words, null, SampleData.timestamp, null, SampleData.timestamp);
  });
  const question = new Approval("ap1", "m2", ApprovalKind.Question, "request_user_input_async", "Which trail comes first?", { replyTo: "m2" }, SampleData.approval.options,
    ApprovalStatus.Pending, null, SampleData.timestamp, null, [new ApprovalQuestion("0", "", "Which trail comes first?", [], false, true, false)]);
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
  const rowOf = (id: string): HTMLElement => part(`nol-teamrun-history-message[data-message-id="${id}"]`);
  const expectInView = (id: string): void => {
    const shown = [...rowOf(id).querySelectorAll(".nol-message-author, .nol-message-content")].map(t => t.getBoundingClientRect());
    const views = [part(".history"), part(".nol-virtual-list-viewport")].map(t => t.getBoundingClientRect());
    expect(shown.filter(t => t.height > 0)).toHaveLength(replies.some(t => id === `m${String(t)}`) ? 2 : 1);
    expect(Math.min(...shown.map(t => t.top))).toBeGreaterThanOrEqual(Math.max(...views.map(t => t.top)));
    expect(Math.max(...shown.map(t => t.bottom))).toBeLessThanOrEqual(Math.min(...views.map(t => t.bottom)));
  };
  const expectLastInView = (requests: number): void => {
    const list = part(".nol-virtual-list-viewport");
    const lines = [...element().querySelectorAll("nol-teamrun-request-out-of-sight > .card:not(.unplaced)")].map(t => t.getBoundingClientRect());
    expect(lines.map(t => t.top >= list.getBoundingClientRect().bottom - 1)).toEqual(Array.from({ length: requests }, () => true));
    expect(list.scrollHeight - list.clientHeight - list.scrollTop).toBeLessThanOrEqual(1);
    expectInView("m11");
  };
  const expectButtonsInView = (): void => {
    const buttons = part(".nol-teamrun-composer-bar").getBoundingClientRect();
    expect(buttons.height).toBeGreaterThan(0);
    expect(buttons.top).toBeGreaterThanOrEqual(part(".nol-teamrun-composer-text").getBoundingClientRect().bottom);
    expect(buttons.bottom).toBeLessThanOrEqual(part(".nol-teamrun-composer-card").getBoundingClientRect().bottom);
    expect(part(".nol-teamrun-composer-card").getBoundingClientRect().bottom).toBeLessThanOrEqual(element().getBoundingClientRect().bottom);
  };
  const write = (box: HTMLTextAreaElement, text: string): void => {
    box.value = text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const scrollToStart = (): void => {
    const viewport = part(".nol-virtual-list-viewport");
    viewport.dispatchEvent(new WheelEvent("wheel"));
    viewport.scrollTop = 0;
  };

  beforeEach(() => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    SizedChat.paint(TextSizeCase.default);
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
    const folder = part(".nol-teamrun-history-open-folder").getBoundingClientRect();
    const form = part(".nol-teamrun-composer-first").getBoundingClientRect();
    const card = part(".nol-teamrun-composer-card").getBoundingClientRect();

    expect([shows(".nol-teamrun-history-empty-text"), shows(".nol-teamrun-history-open-folder")]).toEqual([isShown, isShown]);
    if (isShown)
      expect(folder.bottom).toBeLessThanOrEqual(form.top);
    expect(form.top).toBeGreaterThanOrEqual(part("nol-teamrun-conversation-members").getBoundingClientRect().bottom);
    expect(card.top).toBeGreaterThanOrEqual(form.bottom);
    expectButtonsInView();
  });

  it.each([
    ["the window's first size on a 1280x800 screen", 533, 0, TextSizeCase.default],
    ["the smallest window", 300, 0, TextSizeCase.default],
    ["a large window", 900, 0, TextSizeCase.default],
    ["the window's first size on a 1280x800 screen with a question waiting", 533, 1, TextSizeCase.default],
    ["the smallest window with a question waiting", 300, 1, TextSizeCase.default],
    ["a large window with a question waiting", 900, 1, TextSizeCase.default],
    ["the window's first size on a 1280x800 screen with a question waiting and large messages", 533, 1, TextSizeCase.default.withInterface(12).withMessage(18)]
  ] as const)(
    "keeps a chat's messages in view and in reach over the form in %s", async (_, height, requests, sizes) => {
      SizedChat.paint(sizes);
      context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson())
        .answer(MethodName.ApprovalList, () => [question.toJson()].slice(0, requests));
      await showChat(478, height);
      await Wait.until(() => expectLastInView(requests));
      const viewport = part(".nol-virtual-list-viewport");
      const view = viewport.getBoundingClientRect();
      const form = part(".nol-teamrun-composer-first").getBoundingClientRect();

      expect([viewport.checkVisibility({ visibilityProperty: true }), view.bottom <= form.top + 1, form.height > 0]).toEqual([true, true, true]);
      expectButtonsInView();

      scrollToStart();
      await Wait.until(() => {
        rowOf("m0").scrollIntoView({ block: "center" });
        expectInView("m0");
      });
    });

  it("keeps the message box in the smallest window with a question waiting and large messages", async () => {
    SizedChat.paint(TextSizeCase.default.withInterface(12).withMessage(18));
    context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson()).answer(MethodName.ApprovalList, () => [question.toJson()]);
    await showChat(478, 358);
    await Wait.until(() => expect(element().querySelector("nol-teamrun-request-out-of-sight > .card:not(.unplaced)")).not.toBeNull());

    expectButtonsInView();
    expect(part(".nol-teamrun-composer-first").getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it("keeps the message box's buttons in a short chat with a question waiting and a long draft", async () => {
    context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson()).answer(MethodName.ApprovalList, () => [question.toJson()]);
    await showChat(478, 432);
    await Wait.until(() => expectLastInView(1));
    const box = Required.of(element().querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text"));
    const empty = box.offsetHeight;
    expect(box.scrollHeight).toBe(box.clientHeight);

    write(box, Array.from({ length: 10 }, (_, t) => `Line ${String(t)}`).join("\n"));
    await Wait.until(() => expect(box.offsetHeight).toBeGreaterThan(empty));
    expectButtonsInView();
    await Wait.until(() => expectLastInView(1));

    write(box, String.empty);
    await Wait.until(() => expect(box.offsetHeight).toBe(empty));
    expectButtonsInView();
    expect(part(".nol-teamrun-composer-first").getBoundingClientRect().height).toBeGreaterThan(0);
    await Wait.until(() => expectLastInView(1));
  });

  it.each([
    ["an image in a short chat", 440, TextSizeCase.default, "shot.png", true],
    ["a plain file in a short chat", 432, TextSizeCase.default, "notes.txt", true],
    ["an image in a low chat with large messages", 358, TextSizeCase.default.withInterface(12).withMessage(18), "shot.png", false],
    ["a plain file in a low chat with large messages", 358, TextSizeCase.default.withInterface(12).withMessage(18), "notes.txt", false]
  ] as const)("keeps the message box's buttons with a question waiting and %s", async (_, height, sizes, name, isReplyShown) => {
    SizedChat.paint(sizes);
    context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson()).answer(MethodName.ApprovalList, () => [question.toJson()]);
    await showChat(478, height);
    await Wait.until(() => expect(element().querySelector("nol-teamrun-request-out-of-sight > .card:not(.unplaced)")).not.toBeNull());
    const transfer = new DataTransfer();
    transfer.items.add(name === "shot.png" ? new File([Uint8Array.from(atob(ImagePixels.png(48, 32, "teal")), t => t.charCodeAt(0))], name, { type: "image/png" })
      : new File(["Notes."], name, { type: "text/plain" }));
    const picker = Required.of(element().querySelector<HTMLInputElement>("input[type=file]"));
    picker.files = transfer.files;
    picker.dispatchEvent(new Event("change"));

    await Wait.until(() => expect(part(name === "shot.png" ? ".nol-teamrun-composer-image" : ".nol-teamrun-composer-attachment-name").offsetHeight).toBeGreaterThan(0));
    expectButtonsInView();
    const files = part(".nol-teamrun-composer-attachments");
    expect(part(".nol-teamrun-composer-remove").getBoundingClientRect().bottom).toBeLessThanOrEqual(files.getBoundingClientRect().bottom);
    if (name === "shot.png")
      expect(part(".nol-teamrun-composer-image").offsetHeight).toBeGreaterThan(100);
    if (isReplyShown)
      await Wait.until(() => expectLastInView(1));

    part(".nol-teamrun-composer-remove").click();
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-composer-attachments")).toBeNull());
    expectButtonsInView();
    expect(part(".nol-teamrun-composer-first").getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it("keeps the last reply in view once its chat's question is answered elsewhere, until the reader scrolls", async () => {
    context.answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson()).answer(MethodName.ApprovalList, () => [question.toJson()]);
    await showChat(478, 533);
    await Wait.until(() => {
      expect(fixture.debugElement.query(By.directive(VirtualListComponent)).injector.get(VirtualListComponent).isSettled()).toBe(true);
      expectLastInView(1);
    });
    await fixture.whenStable();
    const height = part(".history").offsetHeight;

    context.emit(EventName.ApprovalUpdated, question.withDecision("yes", SampleData.timestamp).toJson());
    await Wait.until(() => expect(element().querySelector("nol-teamrun-request-out-of-sight > .card")).toBeNull());
    await fixture.whenStable();
    expect(part(".history").offsetHeight).toBe(height);
    expectLastInView(0);

    scrollToStart();
    await Wait.until(() => expect(part(".history").offsetHeight).toBeLessThan(height));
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
