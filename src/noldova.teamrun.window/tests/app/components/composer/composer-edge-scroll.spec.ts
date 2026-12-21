/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { EventName, MethodName, WaitingMessagesPayload, WaitingNotice, WaitingNoticeKind } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ComposerDefaultService } from "../../../../src/app/services/composer-default.service";
import { ComposerDraftService } from "../../../../src/app/services/composer-draft.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { PlanUsageStatus } from "../../../../src/app/services/plan-usage-status";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OwnCorners } from "../../../fixtures/own-corners.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { WaitingMessagesFixture as Waiting } from "../../../fixtures/waiting-messages.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

class EdgeScroll {
  public static readonly lists: readonly string[] = [".nol-teamrun-waiting", ".nol-teamrun-waiting-notices", "nol-teamrun-person-flags .others"];
  public static readonly layouts: readonly (readonly [string, boolean])[] = [["1200px", false], ["480px", false], ["360px", true]];
  public static readonly items: Readonly<Record<string, string>> = {
    ".nol-teamrun-waiting": ".nol-message-content",
    ".nol-teamrun-waiting-notices": ".nol-teamrun-waiting-notice",
    "nol-teamrun-person-flags .others": ".row"
  };

  public static text(index: number): string {
    return Array.from({ length: 12 }, (_t, i) => `Step ${i + 1} of plan ${index + 1} for the garden shed, with words enough to wrap a line.`).join("\n\n");
  }

  public static async showAsync(context: FakeWindowPartContext, width: string, inPanel: boolean): Promise<ComponentFixture<ComposerComponent>> {
    new TeammateFixture(context);
    SampleFlags.listIn(context, ...Array.from({ length: 14 }, (_t, i) => SampleFlags.of(`f${i}`, `Which shelf ${i + 1} goes up first?`)));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: ComposerDraftService.interval, useValue: 60 * 60 * 1000 }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    const fixture = TestBed.createComponent(ComposerComponent);
    const host = fixture.nativeElement as HTMLElement;
    host.style.width = width;
    fixture.componentRef.setInput("conversationId", "c1");
    fixture.componentRef.setInput("inPanel", inPanel);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const notices = Array.from({ length: 14 }, (_t, i) => new WaitingNotice(`n${i}`, WaitingNoticeKind.Command, `Build shelf ${i + 1}`));
    context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1",
      [Waiting.waiting("w1", EdgeScroll.text(0)), Waiting.waiting("w2", EdgeScroll.text(1))], false, notices).toJson());
    await Wait.until(() => expect(host.querySelectorAll(".nol-teamrun-waiting .nol-message-content")).toHaveLength(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(host.querySelector("nol-teamrun-person-flags .more")).not.toBeNull());
    Required.of(host.querySelector<HTMLButtonElement>("nol-teamrun-person-flags .more")).click();
    await Wait.until(() => expect(host.querySelectorAll("nol-teamrun-person-flags .others .row").length).toBeGreaterThan(0));
    return fixture;
  }

  public static trackEdge(list: HTMLElement): number {
    return list.getBoundingClientRect().left + list.clientLeft + list.clientWidth;
  }
}

describe("ComposerComponent's lists that scroll by themselves", () => {
  let context: FakeWindowPartContext;

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    context = SampleData.createContext().answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson());
  });

  afterEach(() => {
    ImageViewerService.release(context);
    PlanUsageStatus.release(context);
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
    AppearanceFixture.reset();
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it.each(EdgeScroll.lists.flatMap(list => EdgeScroll.layouts.map(([width, inPanel]) => [list, width, inPanel] as const)))(
    "puts %s's track at the chat's edge and keeps its rows in the message box's column, clear of the track, in a chat %s wide, in a panel: %s",
    async (list, width, inPanel) => {
      const fixture = await EdgeScroll.showAsync(context, width, inPanel);
      const host = fixture.nativeElement as HTMLElement;
      const chat = Required.of(host.querySelector("form")).getBoundingClientRect();
      const card = Required.of(host.querySelector(".nol-teamrun-composer-card")).getBoundingClientRect();
      const scroller = Required.of(host.querySelector<HTMLElement>(list));
      const box = scroller.getBoundingClientRect();
      const gap = Waiting.space(3);
      const items = [...scroller.querySelectorAll<HTMLElement>(Required.of(EdgeScroll.items[list]))].map(t => t.getBoundingClientRect());

      expect([scroller.scrollHeight > scroller.clientHeight, items.length > 0]).toEqual([true, true]);
      AppearanceFixture.expectPixels(box.left, chat.left);
      AppearanceFixture.expectPixels(box.right, chat.right);
      for (const item of items) {
        expect(item.left, `a row of ${list} starts in the message box's column`).toBeGreaterThanOrEqual(card.left - 1);
        expect(item.right, `a row of ${list} ends in the message box's column`).toBeLessThanOrEqual(card.right + 1);
        expect(item.right, `a row of ${list} ends clear of its track`).toBeLessThanOrEqual(EdgeScroll.trackEdge(scroller) - gap + 1);
      }
    });

  it.each(EdgeScroll.layouts)("keeps the draft's own track inside the message box's rounded corner in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const fixture = await EdgeScroll.showAsync(context, width, inPanel);
      const text = Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text"));
      text.value = EdgeScroll.text(2);
      text.dispatchEvent(new Event("input"));
      await Wait.until(() => expect(text.scrollHeight).toBeGreaterThan(text.clientHeight));

      expect(OwnCorners.roundedEndsOf(text, true)).toBe(1);
    });
});
