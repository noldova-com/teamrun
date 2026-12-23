/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { HostChanges, HostItem, HostReference, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { PullRequestRowComponent } from "../../../../src/app/components/pull-request-row/pull-request-row.component";
import { ChatPullRequest } from "../../../../src/app/models/chat-pull-request";
import { FocusPlace } from "../../../fixtures/focus-place.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PullRequestRowComponent", () => {
  const title = "Keep the list's place when a note is saved while the trail's photos are still being read from the disk";
  let fixture: ComponentFixture<PullRequestRowComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const tooltip = (): string | undefined => document.querySelector("[role=tooltip]")?.textContent.trim();

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: SampleData.createContext() }] });
    fixture = TestBed.createComponent(PullRequestRowComponent);
    const item = new HostItem(new HostReference("git-github", "noldova-com", "app", 1), ReferenceKind.PullRequest, ReferenceState.Open, title,
      "https://github.com/noldova-com/app/pull/1", null, 1, null, 0, new HostChanges(1, 1, 1, "b1", "main", "a".repeat(40)));
    fixture.componentRef.setInput("item", new ChatPullRequest(item, null, ReviewDecision.Waiting, []));
    element().style.width = "1000px";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("gives the whole title in a tooltip once it no longer fits on two lines, and no tooltip while it does", async ({ onTestFailed }) => {
    await fixture.whenStable();
    const button = PartReads.one(element(), ".title");
    const place = FocusPlace.read();
    onTestFailed(() => console.error(`Before the Tab press ${place}.`));
    await userEvent.tab();
    expect([document.activeElement, tooltip()]).toEqual([button, undefined]);

    button.blur();
    element().style.width = "200px";
    await page.elementLocator(button).hover();

    await Wait.until(() => expect(tooltip()).toBe(title));
  });
});
