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
const ANSWER: string = "The tests pass.";

test("Stop beside Send stops the reply that runs, and the queued message is answered next", async ({ app }) => {
  const page = await app.openChatAsync();
  const history = page.locator("nol-teamrun-history-message");
  await app.sendAsync(`${CodexDouble.HOLD_PREFIX}${WORKING}`);
  const running = history.filter({ has: page.getByText(WORKING, { exact: true }) });
  await expect(running).toHaveCount(1, { timeout: 60_000 });

  await app.composer.fill(`${CodexDouble.REPLY_PREFIX}${ANSWER}`);
  await page.getByRole("button", { name: "Other ways to send", exact: true }).click();
  await page.getByRole("menuitem", { name: "Queue" }).click();
  await expect(app.composer).toHaveValue("");
  await expect(page.getByText(ANSWER, { exact: true })).toHaveCount(0);
  await page.locator(".nol-teamrun-composer-stop").click();

  await expect(running.getByText("Cancelled", { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(ANSWER, { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".nol-teamrun-composer-stop")).toHaveCount(0, { timeout: 60_000 });
  expect(app.unexpectedFailures).toEqual([]);
});
