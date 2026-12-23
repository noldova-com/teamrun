/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator, type Page } from "playwright/test";

import { ChatDocks } from "./fixtures/chat-docks.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const PLACE_PATTERN: string = `Organization · ${DocsTeam.ORGANIZATION} · (.+ · )?${DocsTeam.BUILDER}$`;
const PLACE: RegExp = new RegExp(`^${PLACE_PATTERN}`, "u");
const PREVIEW_PLACE: RegExp = new RegExp(`^Preview ${PLACE_PATTERN}`, "u");
const TOOLTIP: RegExp = new RegExp(`^\\s*${PLACE_PATTERN.slice(0, -1)}\\s*$`, "u");
const FULL_TITLE: string = `Organization · ${DocsTeam.BUILDER}`;
const ORGANIZATION_ICON: string = "lan";

const expectLookAsync = async (tab: Locator, spoken: RegExp): Promise<void> => {
  await expect(tab, "a screen reader reads the teammate's place after its name").toHaveAccessibleDescription(spoken, { timeout: 60_000 });
  await expect(tab.locator(".nol-tab-leading").first()).toContainText(ORGANIZATION_ICON);
};

const openChatAsync = async (page: Page): Promise<Locator> => {
  const explorer = page.getByRole("tree", { name: "Organizations", exact: true });
  const teammate = explorer.locator(".nol-teamrun-teammate-name", { hasText: DocsTeam.BUILDER }).first();
  await expect(async () => {
    const closed = explorer.locator("[role='treeitem'][aria-expanded='false'] .nol-teamrun-twistie").first();
    if (await closed.isVisible())
      await closed.click({ timeout: 1_000 });
    await expect(teammate).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
  await teammate.click();
  const tab = TeamRunApp.tabOf(page, DocsTeam.BUILDER);
  await expect(tab).toBeVisible({ timeout: 60_000 });
  return tab;
};

test("an Organization chat's tab shows and speaks the teammate's place, also in the background after a restart with no TeamRun view shown",
  async ({ app }, testInfo) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    await DocsTeam.seedAsync(app, page, scene);
    const tab = await openChatAsync(page);
    await expectLookAsync(tab, PREVIEW_PLACE);
    await tab.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Keep open", exact: true }).click();
    await expectLookAsync(tab, PLACE);
    await tab.hover();
    await expect(page.getByRole("tooltip")).toHaveText(TOOLTIP);

    await page.getByRole("button", { name: /^Search chats, messages, commands and settings/u }).click();
    await page.getByRole("combobox", { name: /^Search / }).fill(FULL_TITLE);
    const results = page.locator(".cdk-overlay-container .nol-search-pane").getByRole("option");
    await expect(results.filter({ hasText: FULL_TITLE }).first()).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(tab).toHaveAttribute("aria-selected", "false");
    for (const side of ["Left", "Right"])
      await ChatDocks.collapseDockAsync(page, side);
    await testInfo.attach("before-restart", { body: await page.screenshot(), contentType: "image/png" });
    expect(app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);

    const restarted = await app.startAsync();
    const restored = TeamRunApp.tabOf(restarted, DocsTeam.BUILDER);
    await expect(restored).toBeAttached({ timeout: 60_000 });
    await expectLookAsync(restored, PLACE);
    await testInfo.attach("restarted", { body: await restarted.screenshot(), contentType: "image/png" });
    await expect(restored, "the chat stays in the background").toHaveAttribute("aria-selected", "false");
    for (const side of ["Left", "Right", "Bottom"])
      expect(await ChatDocks.isCollapsedAsync(restarted, side), `the ${side} dock shows no view`).toBe(true);
    expect(app.unexpectedFailures).toEqual([]);
  });
