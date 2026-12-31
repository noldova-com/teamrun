/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Page } from "playwright/test";

import { PermissionAnswers } from "./fixtures/permission-answers.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const CLICKS: string = "clicks";

async function showCardAsync(page: Page, leavesUnderPointer: boolean): Promise<void> {
  await page.evaluate(({ clicks, leaves }) => {
    const card = document.createElement("nol-permission-card");
    card.style.cssText = "position: fixed; top: 0; left: 0; z-index: 10000";
    const allow = document.createElement("button");
    allow.textContent = "Allow once";
    allow.addEventListener("click", () => {
      document.body.dataset[clicks] = String(Number(document.body.dataset[clicks] ?? "0") + 1);
      allow.disabled = true;
    });
    if (leaves)
      allow.addEventListener("mouseenter", () => card.remove());
    card.append(allow);
    document.body.append(card);
  }, { clicks: CLICKS, leaves: leavesUnderPointer });
}

test("allowing until an answer comes clicks a card once and keeps looking while its answer is held", async ({ app }) => {
  const page = await app.openChatAsync();
  await showCardAsync(page, false);
  let looks = 0;
  await PermissionAnswers.allowUntilAsync(page, async () => {
    looks++;
    if (looks === 3)
      await page.locator("nol-permission-card").evaluate(t => t.remove());
    return looks > 3;
  }, 120_000);

  expect(await page.evaluate(clicks => document.body.dataset[clicks], CLICKS)).toBe("1");
  expect(app.unexpectedFailures).toEqual([]);
});

test("allowing until an answer comes looks for it again when a card goes away under the pointer", async ({ app }) => {
  const page = await app.openChatAsync();
  await showCardAsync(page, true);
  await PermissionAnswers.allowUntilAsync(page, async () => await page.locator("nol-permission-card").count() === 0, 120_000);

  expect(await page.evaluate(clicks => document.body.dataset[clicks] ?? "0", CLICKS)).toBe("0");
  expect(app.unexpectedFailures).toEqual([]);
});
