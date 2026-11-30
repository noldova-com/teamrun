/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ThemeMode } from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { HistoryWarmUpComponent } from "../../../../src/app/components/history-warm-up/history-warm-up.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { ChatPages } from "../../../../src/app/services/pages/chat-pages";
import { PagesClock } from "../../../../src/app/services/pages/pages-clock";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryWarmUpComponent", () => {
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<HistoryWarmUpComponent>;
  let root: HTMLElement;

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    const clock = new FakeClock(Date.parse(SampleData.timestamp));
    TestBed.configureTestingModule({
      providers: [
        { provide: WindowPartTokens.context, useValue: context },
        { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() },
        { provide: ClockService, useValue: clock },
        { provide: PagesClock, useValue: clock },
        ChatStoreService.provider,
        provideMarkdown(),
        provideCodeHighlighting()
      ]
    });
    fixture = TestBed.createComponent(HistoryWarmUpComponent);
    fixture.autoDetectChanges();
    root = PartReads.elementOf(fixture.nativeElement);
    await fixture.whenStable();
  });

  afterEach(() => {
    ImageViewerService.release(context);
    ChatPages.release(context);
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("renders a question and a reply in Markdown, laid out with room, hidden from the reader and from focus", async () => {
    await Wait.until(() => expect([...root.querySelectorAll(".nol-markdown-view li")].map(t => t.textContent?.trim())).toEqual(["one", "two"]),
      MarkdownWait.coldImport);
    const rows = [...root.querySelectorAll("nol-teamrun-history-message")];
    const code = root.querySelector(".nol-markdown-view code")?.getBoundingClientRect();

    expect([rows.length, rows[0]?.textContent?.includes(Resources.historyWarmUpQuestion), root.querySelector(".nol-markdown-view strong")?.textContent,
      root.getAttribute("aria-hidden"), root.hasAttribute("inert")]).toEqual([2, true, "bold", "true", true]);
    expect([(code?.width ?? 0) > 0, (code?.height ?? 0) > 0]).toEqual([true, true]);
  });

  it("lays itself out a viewport wide, wholly past the viewport's start edge, and hidden, so it never shows over the page", async () => {
    await Wait.until(() => expect(root.querySelectorAll("nol-teamrun-history-message")).toHaveLength(2), MarkdownWait.coldImport);
    const box = root.getBoundingClientRect();
    const style = getComputedStyle(root);

    expect([box.right <= 0, box.height > 0, style.position, style.visibility]).toEqual([true, true, "fixed", "hidden"]);
    AppearanceFixture.expectPixels(box.width, window.innerWidth);
  });
});
