/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

test("the teammates page's shots: the Teammates tab with three teammates, Edit teammate for Reviewer, its custom context window and a chat's members bar", async ({ app }) => {
  const scene = new DocsScene();
  const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  const team = await DocsTeam.seedAsync(app, page, scene);
  const members = team.panel.getByRole("group", { name: "Chat members", exact: true });
  await expect(members.getByRole("button", { name: DocsTeam.REVIEWER, exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "teammates-members-bar", members);

  await DocsTeam.runCommandAsync(page, "Manage teammates");
  const teammates = page.locator("nol-teamrun-teammates-view");
  await expect(teammates.getByText(DocsTeam.TESTER, { exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "teammates-tab", teammates);

  await teammates.getByRole("button", { name: `Edit ${DocsTeam.REVIEWER}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(DocsTeam.REVIEWER);
  await DocsShot.takeAsync(page, "teammates-dialog", dialog);
  await dialog.locator("nol-select.nol-teamrun-context-window").getByRole("button").click();
  await page.getByRole("listbox", { name: "Context window" }).getByRole("option", { name: "Custom" }).click();
  const contextWindow = dialog.locator(".nol-teamrun-field").filter({ has: page.locator("nol-select.nol-teamrun-context-window") });
  await expect(contextWindow).toContainText("Type a size of 100K or more, with K or M after it.");
  await DocsShot.takeAsync(page, "messages-context-window", contextWindow);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(app.unexpectedFailures).toEqual([]);
});
