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
import { Chat, ChatListParams, DetailKind, Message, MessageAuthor, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode, VirtualListComponent } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DocsShot } from "../../../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent's width", () => {
  const at = SampleData.timestamp;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const viewport = (): HTMLElement => Required.of(root().querySelector<HTMLElement>(".nol-virtual-list-viewport"));
  const list = (): VirtualListComponent<unknown> => fixture.debugElement.query(By.directive(VirtualListComponent)).injector.get<VirtualListComponent<unknown>>(VirtualListComponent);
  const rowOf = (id: string): HTMLElement => Required.of(root().querySelector<HTMLElement>(`nol-teamrun-history-message[data-message-id="${id}"]`));

  beforeEach(async () => {
    await page.viewport(900, 800);
    DocsShot.showColumn();
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    const messages = Array.from({ length: 30 }, (_, t) => new Message(`m${String(t)}`, "c1", t, t % 2 === 0 ? MessageAuthor.User : MessageAuthor.Provider,
      t % 2 === 0 ? null : `m${String(t - 1)}`, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, `Sign ${String(t)} points to the lake. `.repeat(12))],
      t % 2 === 0 ? null : SampleData.provenance, at, t % 2 === 0 ? null : at, at));
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [new Chat("c1", "p1", "Trail notes", at, at).toJson()] : [])
      .answer(MethodName.MessagePage, () => SampleData.page(messages, false, false).toJson());
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, CodeHighlightingFixture.sharedShiki] });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    DocsShot.hideColumn();
  });

  it("keeps a scrolled-up reader's place while the chat is dragged narrower and wider across the width where its right side moves", async () => {
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    Object.assign(root().style, { width: "660px", height: "700px" });
    fixture.autoDetectChanges();
    await Wait.until(() => {
      expect(viewport().scrollTop).toBeGreaterThan(200);
      expect(list().isSettled()).toBe(true);
    }, MarkdownWait.coldImport);
    viewport().dispatchEvent(new WheelEvent("wheel"));
    viewport().scrollTop = Math.round(viewport().scrollHeight / 2);
    await AccessibilityFixture.framesAsync(2);
    await Wait.until(() => expect(list().isSettled()).toBe(true));
    const top = viewport().getBoundingClientRect().top;
    const read = Required.of([...root().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].find(t => t.getBoundingClientRect().bottom > top));
    const id = Required.of(read.dataset["messageId"]);
    const place = read.getBoundingClientRect().top;
    const places: number[] = [];
    const heights: number[] = [];

    for (const width of [600, 560, 545, 544, 543, 520, 480, 520, 543, 544, 545, 560, 600, 660]) {
      root().style.width = `${String(width)}px`;
      await AccessibilityFixture.framesAsync(2);
      await Wait.until(() => expect(list().isSettled()).toBe(true));
      places.push(Math.abs(rowOf(id).getBoundingClientRect().top - place));
      heights.push(rowOf(id).getBoundingClientRect().height);
    }

    expect(places.filter(t => t > 1)).toEqual([]);
    expect(new Set(heights).size).toBeGreaterThan(1);
  });
});
