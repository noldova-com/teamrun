/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { EventName, MessageDelivery, MethodName, type WaitingMessage, WaitingMessagesPayload } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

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
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { WaitingMessagesFixture as Waiting } from "../../../fixtures/waiting-messages.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

class ComposerScroll {
  public static readonly layouts: readonly (readonly [string, boolean])[] = [["1200px", false], ["480px", false], ["360px", true]];

  public static text(index: number): string {
    return Array.from({ length: 12 }, (_t, i) => `Step ${i + 1} of plan ${index + 1} for the garden shed, with words enough to wrap a line.`).join("\n\n");
  }

  public static async showAsync(context: FakeWindowPartContext, width: string, inPanel: boolean): Promise<ComponentFixture<ComposerComponent>> {
    new TeammateFixture(context);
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
    ComposerScroll.list(context, Waiting.waiting("w1", ComposerScroll.text(0)), Waiting.waiting("w2", ComposerScroll.text(1)));
    await Wait.until(() => expect(host.querySelectorAll(".nol-teamrun-waiting .nol-message-content")).toHaveLength(2), MarkdownWait.coldImport);
    return fixture;
  }

  public static list(context: FakeWindowPartContext, ...messages: readonly WaitingMessage[]): void {
    context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1", messages, false, []).toJson());
  }

  public static failed(id: string, failure: string | null): WaitingMessage {
    return Waiting.waiting(id, ComposerScroll.text(1), MessageDelivery.Queue, [], failure);
  }

  public static listOf(fixture: ComponentFixture<ComposerComponent>): HTMLElement {
    return Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(".nol-teamrun-waiting"));
  }

  public static footOf(list: HTMLElement): HTMLElement {
    return Required.of([...list.querySelectorAll<HTMLElement>(".nol-teamrun-waiting-foot")].at(-1));
  }

  public static failureLinesOf(list: HTMLElement): number {
    const failure = Required.of([...list.querySelectorAll<HTMLElement>(".nol-teamrun-waiting-state.failed")].at(-1));
    return Math.round(failure.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(failure).lineHeight));
  }

  public static trackShareOf(list: HTMLElement): number {
    const style = getComputedStyle(list, "::-webkit-scrollbar-track");
    return 1 - (Number.parseFloat(style.marginTop) + Number.parseFloat(style.marginBottom)) / list.clientHeight;
  }

  public static async expectTrackAtBoxEdgesAsync(list: HTMLElement): Promise<void> {
    for (const part of [0, 0.5, 1])
      await Wait.until(() => {
        list.scrollTop = (list.scrollHeight - list.clientHeight) * part;
        const view = list.getBoundingClientRect();
        const strip = getComputedStyle(list, "::after");
        const end = strip.visibility === "visible" ? view.bottom - Number.parseFloat(strip.height) - Number.parseFloat(strip.bottom) : view.bottom;
        const boxes = [...list.querySelectorAll<HTMLElement>(".nol-message-content")].map(t => t.getBoundingClientRect()).filter(t => t.bottom > view.top && t.top < end);
        const track = getComputedStyle(list, "::-webkit-scrollbar-track");

        expect([list.scrollHeight > list.clientHeight, strip.visibility]).toEqual([true, part === 1 ? "hidden" : "visible"]);
        expect(ComposerScroll.trackShareOf(list)).toBeGreaterThan(0.5);
        const top = view.top + (Number.parseFloat(track.marginTop) || 0) - Math.max(view.top, Math.min(...boxes.map(t => t.top)));
        const bottom = view.bottom - Number.parseFloat(track.marginBottom) - Math.min(end, Math.max(...boxes.map(t => t.bottom)));
        AppearanceFixture.expectPixels(top, 0);
        if (part === 1)
          expect(Math.abs(bottom)).toBeLessThan(1);
        else
          AppearanceFixture.expectPixels(bottom, 0);
      });
  }
}

describe("ComposerComponent's lists that scroll by themselves", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let context: FakeWindowPartContext;

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    context = SampleData.createContext().answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson());
  });

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    ImageViewerService.release(context);
    PlanUsageStatus.release(context);
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
    AppearanceFixture.reset();
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it.each(ComposerScroll.layouts)("runs the waiting list's track from its messages' top edge to their bottom edge, at the start, the middle and the end of its scroll, in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const fixture = await ComposerScroll.showAsync(context, width, inPanel);

      await ComposerScroll.expectTrackAtBoxEdgesAsync(ComposerScroll.listOf(fixture));
    });

  it.each(ComposerScroll.layouts)("ends the waiting list's track above a last message with one to three lines of failure in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const list = ComposerScroll.listOf(await ComposerScroll.showAsync(context, width, inPanel));
      const foot = ComposerScroll.footOf(list);
      foot.style.whiteSpace = "pre-line";
      const heights: number[] = [];
      for (const failure of ["Failed", "Failed\nagain", "Failed\nagain\ntoday"]) {
        ComposerScroll.list(context, ComposerScroll.failed("w1", null), ComposerScroll.failed("w2", failure));
        await Wait.until(() => expect(ComposerScroll.failureLinesOf(list)).toBe(failure.split("\n").length));
        await ComposerScroll.expectTrackAtBoxEdgesAsync(list);
        heights.push(foot.getBoundingClientRect().height);
      }

      expect([Required.of(heights[1]) > Required.of(heights[0]), Required.of(heights[2]) > Required.of(heights[1])]).toEqual([true, true]);
    });

  it("ends the waiting list's track above the last message as its failure is resized, clears, moves to a new last message and comes back", async () => {
    const failure = "TeamRun couldn't tell whether the reply got this message. Check the reply, then send the message again or remove it.";
    const fixture = await ComposerScroll.showAsync(context, "1200px", false);
    const host = fixture.nativeElement as HTMLElement;
    const list = ComposerScroll.listOf(fixture);
    const plain = ComposerScroll.footOf(list).getBoundingClientRect().height;
    ComposerScroll.list(context, ComposerScroll.failed("w1", failure));
    await Wait.until(() => expect(list.querySelectorAll(".failed")).toHaveLength(1));
    await ComposerScroll.expectTrackAtBoxEdgesAsync(list);
    const wide = ComposerScroll.failureLinesOf(list);
    host.style.width = `${AppearanceFixture.toPixels(23.5)}px`;
    await Wait.until(() => expect(ComposerScroll.failureLinesOf(list)).toBeGreaterThan(Math.max(wide, 2)));
    await ComposerScroll.expectTrackAtBoxEdgesAsync(list);
    ComposerScroll.list(context, ComposerScroll.failed("w1", null));
    await Wait.until(() => AppearanceFixture.expectPixels(ComposerScroll.footOf(list).getBoundingClientRect().height, plain));
    await ComposerScroll.expectTrackAtBoxEdgesAsync(list);
    ComposerScroll.list(context, ComposerScroll.failed("w1", null), ComposerScroll.failed("w2", failure));
    await Wait.until(() => expect(list.querySelectorAll(".nol-message-content")).toHaveLength(2));
    await ComposerScroll.expectTrackAtBoxEdgesAsync(list);
    ComposerScroll.list(context);
    await Wait.until(() => expect(host.querySelector(".nol-teamrun-waiting")).toBeNull());
    ComposerScroll.list(context, ComposerScroll.failed("w3", failure));
    await Wait.until(() => expect(host.querySelectorAll(".nol-teamrun-waiting .nol-message-content")).toHaveLength(1));

    await ComposerScroll.expectTrackAtBoxEdgesAsync(ComposerScroll.listOf(fixture));
  });

  it.each([["the only message", 1], ["the last of two messages", 2]] as const)(
    "keeps half of the waiting list for its track in a short, narrow panel when the failure of %s is taller than the list", async (_place, count) => {
      await page.viewport(360, 400);
      const list = ComposerScroll.listOf(await ComposerScroll.showAsync(context, "360px", true));
      const failure = "TeamRun couldn't tell whether the reply got this message. ".repeat(8).trim();
      ComposerScroll.list(context, ...[ComposerScroll.failed("w1", null), ComposerScroll.failed("w2", failure)].slice(-count));
      await Wait.until(() => {
        expect(list.querySelectorAll(".nol-message-content")).toHaveLength(count);
        expect(ComposerScroll.footOf(list).getBoundingClientRect().height).toBeGreaterThan(list.clientHeight);
        expect(ComposerScroll.trackShareOf(list)).toBeCloseTo(0.5, 1);
      });
      const track = getComputedStyle(list, "::-webkit-scrollbar-track");
      list.scrollTop = 0;

      expect(Number.parseFloat(track.marginTop) || 0).toBe(0);
      AppearanceFixture.expectPixels(Required.of(list.querySelector<HTMLElement>(".nol-message-content")).getBoundingClientRect().top, list.getBoundingClientRect().top);
    });

  it.each(ComposerScroll.layouts)("lines the waiting messages up with the message box, with a bar beside them and without one, in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const fixture = await ComposerScroll.showAsync(context, width, inPanel);
      const list = ComposerScroll.listOf(fixture);
      const card = Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(".nol-teamrun-composer-card"));
      const expectInLine = (isScrolling: boolean): void => {
        const box = Required.of([...list.querySelectorAll<HTMLElement>(".nol-message-content")].at(-1)).getBoundingClientRect();
        const foot = ComposerScroll.footOf(list).getBoundingClientRect();
        expect(list.scrollHeight > list.clientHeight).toBe(isScrolling);
        AppearanceFixture.expectPixels(box.right, card.getBoundingClientRect().right);
        AppearanceFixture.expectPixels(foot.left, card.getBoundingClientRect().left);
        AppearanceFixture.expectPixels(foot.right, card.getBoundingClientRect().right);
      };
      expectInLine(true);
      ComposerScroll.list(context, Waiting.waiting("w3", "Then the roof."));
      await Wait.until(() => expect(list.querySelectorAll(".nol-message-content")).toHaveLength(1));

      await Wait.until(() => expectInLine(false));
    });

  it.each(ComposerScroll.layouts)("keeps the draft's own track inside the message box's rounded corner in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const fixture = await ComposerScroll.showAsync(context, width, inPanel);
      const text = Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(".nol-teamrun-composer-text"));
      text.value = ComposerScroll.text(2);
      text.dispatchEvent(new Event("input"));
      await Wait.until(() => expect(text.scrollHeight).toBeGreaterThan(text.clientHeight));

      expect(OwnCorners.roundedEndsOf(text, true)).toBe(1);
    });
});
