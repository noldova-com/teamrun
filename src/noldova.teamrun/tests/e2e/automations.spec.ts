/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Page } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const MANAGE: string = "Manage automations";
const NAME: string = "Update the packages";
const WORK: string = "Update the project's packages and tell me what changed.";

async function openFromViewMenuAsync(app: TeamRunApp, page: Page): Promise<void> {
  if (process.platform !== "darwin") {
    await (await TeamRunApp.openMenuAsync(page, "View", "desktop.view")).getByRole("menuitem", { name: MANAGE, exact: true }).click();
    return;
  }
  expect(await app.electronApp.evaluate(({ Menu }, manage) => {
    const item = Menu.getApplicationMenu()?.items.find(t => t.label === "View" || t.label === "&View")?.submenu?.items.find(t => t.label === manage);
    item?.click();
    return item?.label;
  }, MANAGE)).toBe(MANAGE);
}

test("opens the automations from the View menu and from Settings, and tells of a run that waits until the person answers it", async ({ app }) => {
  const scene = new DocsScene().ask(WORK, "npm update");
  const page = await app.openChatAsync(scene.variablesIn(app.work));
  await DocsTeam.seedAsync(app, page, scene);

  await openFromViewMenuAsync(app, page);
  const view = page.locator("nol-teamrun-automations-view");
  await expect(view.getByText("A teammate starts work by itself while TeamRun is open.", { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  await view.getByRole("button", { name: "Add automation", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(NAME);
  await dialog.getByRole("textbox", { name: "What to do", exact: true }).fill(WORK);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });

  await view.locator(".nol-teamrun-row-menu").click();
  await page.getByRole("menuitem", { name: "Run now", exact: true }).click();
  const run = view.locator(".nol-teamrun-automation-run");
  await expect(run).toHaveAttribute("data-state", "WaitsForPerson", { timeout: 60_000 });
  await page.locator("nol-notifications .nol-notifications-item").click();
  const notice = page.locator(".nol-notifications-row").filter({ hasText: `“${NAME}” waits for you` });
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await notice.locator(".nol-notifications-open").click();
  const panel = page.getByRole("tabpanel", { name: new RegExp(`^${NAME}(,|$)`, "u") });
  await panel.locator("nol-permission-card").getByRole("button", { name: "Allow", exact: true }).click({ timeout: 60_000 });
  await expect(panel.getByText(`${CodexDouble.ASK_PREFIX}"accept"`, { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(notice).toHaveCount(0);

  await page.locator("nol-window-row").getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "TeamRun");
  await page.locator("nol-settings").getByRole("button", { name: MANAGE, exact: true }).click();
  await expect(run).toHaveAttribute("data-state", "Done", { timeout: 60_000 });
  expect(app.unexpectedFailures).toEqual([]);
});

test("saves the automation a teammate suggests once the person allows it", async ({ app }) => {
  const asked = "Update the packages every Monday at 9.";
  const scene = new DocsScene().tools(asked, [new DocsTool("teamrun_propose_automation", { name: NAME, text: WORK, repeat: "Weekdays", days: ["Monday"], time: "09:00" })],
    "I suggested it.");
  const page = await app.openChatAsync(scene.variablesIn(app.work));
  await DocsTeam.seedAsync(app, page, scene);

  await app.sendAsync(asked);
  const card = page.locator("nol-permission-card");
  await expect(card).toContainText("Monday at 09:00", { timeout: 60_000 });
  await expect(card).toContainText(WORK);
  await card.getByRole("button", { name: "Allow once", exact: true }).click();
  await expect(card).toBeHidden({ timeout: 60_000 });
  await openFromViewMenuAsync(app, page);
  await expect(page.locator("nol-teamrun-automations-view").getByText(NAME, { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  expect(app.unexpectedFailures).toEqual([]);
});
