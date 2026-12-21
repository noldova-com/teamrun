/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { EventName, MethodName, WaitingMessagesPayload } from "@noldova/teamrun.protocol";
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
    context.emit(EventName.WaitingMessagesChanged, new WaitingMessagesPayload("c1",
      [Waiting.waiting("w1", ComposerScroll.text(0)), Waiting.waiting("w2", ComposerScroll.text(1))], false, []).toJson());
    await Wait.until(() => expect(host.querySelectorAll(".nol-teamrun-waiting .nol-message-content")).toHaveLength(2), MarkdownWait.coldImport);
    return fixture;
  }

  public static trackInsetsOf(list: HTMLElement): readonly [number, number] {
    const style = getComputedStyle(list, "::-webkit-scrollbar-track");
    return [Number.parseFloat(style.marginTop), Number.parseFloat(style.marginBottom)];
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

  it.each(ComposerScroll.layouts)("keeps the waiting list's track between its messages' rounded corners in a chat %s wide, in a panel: %s",
    async (width, inPanel) => {
      const fixture = await ComposerScroll.showAsync(context, width, inPanel);
      const list = Required.of((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(".nol-teamrun-waiting"));
      const content = Required.of(list.querySelector<HTMLElement>(".nol-teamrun-waiting-list")).getBoundingClientRect();
      const bubbles = [...list.querySelectorAll<HTMLElement>(".nol-message-content")];
      const first = Required.of(bubbles.at(0));
      const radius = Number.parseFloat(getComputedStyle(first).borderTopRightRadius);
      const [start, end] = ComposerScroll.trackInsetsOf(list);

      expect([list.scrollHeight > list.clientHeight, radius > 0]).toEqual([true, true]);
      AppearanceFixture.expectPixels(start, first.getBoundingClientRect().top - content.top + radius);
      AppearanceFixture.expectPixels(end, content.bottom - Required.of(bubbles.at(-1)).getBoundingClientRect().bottom + radius);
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
