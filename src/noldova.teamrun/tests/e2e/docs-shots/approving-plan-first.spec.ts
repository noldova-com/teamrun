/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class ApprovingPlanFirst {
  public static readonly WORKING: string = "Renaming the parser's methods across the project.";
  public static readonly NOTE: string = "Plan first is on, and Codex didn't confirm it switched this reply to planning, so TeamRun stopped it. "
    + "Its next reply starts in a new session.";
}

test("the approving page's Plan first shot: a cancelled Codex reply with its step opened, saying TeamRun stopped it", async ({ app }) => {
  const page = await app.openChatAsync({}, [], DocsScene.SCALE_SWITCHES);
  await expect(page.locator("nol-teamrun-conversation-members .nol-teamrun-member")).toHaveCount(1, { timeout: 60_000 });

  await app.sendAsync(`${CodexDouble.HOLD_PREFIX}${ApprovingPlanFirst.WORKING}`);
  const reply = page.locator("nol-teamrun-history-message").filter({ has: page.getByText(ApprovingPlanFirst.WORKING, { exact: true }) });
  await expect(reply).toHaveCount(1, { timeout: 60_000 });
  await page.locator(".nol-teamrun-composer-access").click();
  const planFirst = page.locator(".nol-teamrun-plan-first");
  await expect(planFirst).toBeEnabled();
  await planFirst.click();

  await expect(reply.getByText("Cancelled", { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("Escape");
  await reply.getByRole("button", { name: "1 step", exact: true }).click();
  const step = reply.getByRole("button", { name: ApprovingPlanFirst.NOTE, exact: true });
  await step.click();
  await expect(step).toHaveAttribute("aria-expanded", "true");
  await DocsShot.takeAsync(page, "approving-plan-first-stop", reply);
  expect(app.unexpectedFailures).toEqual([]);
});
