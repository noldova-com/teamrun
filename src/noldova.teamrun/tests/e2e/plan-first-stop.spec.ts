/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const WORKING: string = "Renaming the parser's methods across the project.";
const NOTE: string = "Plan first is on, and Codex didn't confirm it switched this reply to planning, so TeamRun stopped it. "
  + "Its next reply starts in a new session.";
const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];

test("A running reply whose provider can't switch it to planning stops with a note under it once Plan first turns on", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  await expect(page.locator("nol-teamrun-conversation-members .nol-teamrun-member")).toHaveCount(1, { timeout: 60_000 });

  await app.sendAsync(`${CodexDouble.HOLD_PREFIX}${WORKING}`);
  const reply = page.locator("nol-teamrun-history-message").filter({ has: page.getByText(WORKING, { exact: true }) });
  await expect(reply).toHaveCount(1, { timeout: 60_000 });
  await page.locator(".nol-teamrun-composer-access").click();
  const planFirst = page.locator(".nol-teamrun-plan-first");
  await expect(planFirst).toBeEnabled();
  await planFirst.click();

  await expect(reply.getByText("Cancelled", { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("Escape");
  await reply.getByRole("button", { name: "1 step", exact: true }).click();
  const step = reply.getByRole("button", { name: NOTE, exact: true });
  await step.click();
  await expect(step).toHaveAttribute("aria-expanded", "true");
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await testInfo.attach(`approving-plan-first-stop-${look}`, { body: await reply.screenshot(), contentType: "image/png" });
  }
  expect(app.unexpectedFailures).toEqual([]);
});
