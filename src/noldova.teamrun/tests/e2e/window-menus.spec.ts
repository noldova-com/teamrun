/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator, type Page } from "playwright/test";

import { test } from "./fixtures/teamrun-app.fixture.ts";

const QUIT_ROW: RegExp = process.platform === "win32" ? /^Exit$/u : /^Quit\b/u;

const openMenuAsync = async (page: Page, title: string, place: string): Promise<Locator> => {
  await page.locator("nol-menu-bar").getByRole("menuitem", { name: title, exact: true }).click({ timeout: 60_000 });
  const menu = page.locator(`.cdk-overlay-container nol-menu[data-place="${place}"]`);
  await expect(menu).toBeVisible();
  return menu;
};

test.describe("the menus in the window's top row", () => {
  test.skip(process.platform === "darwin", "macOS shows its own menu bar, with About and Quit in the TeamRun menu.");

  test("Help ends with About TeamRun, which tells the version, and File with the row that ends TeamRun", async ({ app }) => {
    const page = await app.openChatAsync();

    const help = await openMenuAsync(page, "Help", "desktop.help");
    await expect(help.getByRole("menuitem").filter({ hasText: "TeamRun documentation" })).toBeVisible();
    await help.getByRole("menuitem").last().click();
    const about = page.getByRole("region", { name: "About TeamRun", exact: true });
    await expect(about).toBeVisible();
    await expect(about).toContainText(/\d+\.\d+\.\d+/u);

    const file = await openMenuAsync(page, "File", "desktop.file");
    const last = file.getByRole("menuitem").last();
    await expect(last).toHaveAccessibleName(QUIT_ROW);
    await last.click();
    expect(await app.waitForExitAsync()).toBe(0);
  });
});
