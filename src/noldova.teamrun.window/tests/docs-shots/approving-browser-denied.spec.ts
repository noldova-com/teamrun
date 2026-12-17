/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DeniedBrowserStep } from "../fixtures/denied-browser-step.fixture";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { Required } from "../fixtures/required.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("A denied Browser step and the same step tried again, on the Following and approving page", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let step: DeniedBrowserStep;

  beforeEach(async () => {
    await page.viewport(1200, 1500);
    DocsShot.showColumn();
    step = DeniedBrowserStep.create();
    await step.showAsync();
  });

  afterEach(async () => {
    await page.viewport(viewportWidth, viewportHeight);
    DocsShot.hideColumn();
    AppearanceFixture.reset();
    step.release();
  });

  it("shows who decided each of the two steps, and the page and the button only on the one that ran", async () => {
    await step.expandAsync();

    const titles = step.texts(".call-title");
    expect(titles).toHaveLength(2);
    expect(titles[0]).toContain("you denied it");
    expect(titles[1]).toBe("Clicked \"Reserve a spot\" · you allowed it");
    const ran = [...step.element.querySelectorAll<HTMLButtonElement>("li.call button.call-row")];
    expect(ran.map(t => t.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    Required.of(ran[1]).click();
    await Wait.until(() => expect(step.texts(".step-page")).toEqual(["trails.example.com/ridge-hike"]));
    await DocsShot.takeAsync("approving-browser-denied", DocsShot.rowOf(PartReads.one(step.element, ".activity-toggle")), true);
  });
});
