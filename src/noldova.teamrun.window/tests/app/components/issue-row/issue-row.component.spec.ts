/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ReferenceState } from "@noldova/git.hosting.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { IssueRowComponent } from "../../../../src/app/components/issue-row/issue-row.component";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("IssueRowComponent", () => {
  const title = "Keep a note's photos when its trail is renamed while the photos are still being read from the disk";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<IssueRowComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(IssueRowComponent);
    fixture.componentRef.setInput("item", PullRequestSamples.issue("trail-notes", 214, ReferenceState.Open, title));
    element().style.width = "200px";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("shows an issue's title, repository and number, the whole title in a tooltip once it is cut, and opens its page", async () => {
    await fixture.whenStable();
    const button = PartReads.one(element(), ".title");
    expect([PartReads.text(element(), ".title"), PartReads.text(element(), ".repository"), PartReads.text(element(), ".number")])
      .toEqual([title, "trail-notes", "#214"]);
    expect(button.getBoundingClientRect().height).toBe(36);

    await page.elementLocator(button).hover();
    await Wait.until(() => expect(document.querySelector("[role=tooltip]")?.textContent.trim()).toBe(title));
    button.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/trail-notes/issues/214"]);
  });
});
