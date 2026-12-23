/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const SCRATCH_PAGE: string = "Scratch folders";
const CHAT: string = "Trail map";
const KILOBYTE: number = 1024;

test("a chat's scratch folder shows its size in the folder menu and in Settings' own page, and its contents from both", async ({ app }) => {
  const page = await app.openChatAsync();
  const work = path.join(app.work, "site");
  mkdirSync(work);
  const projectId = /"id":"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "open-folder", work, "--json"]))?.[1];
  const chatId = /"id":"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "new-chat", String(projectId), "--title", CHAT, "--json"]))?.[1];
  expect(chatId).toBeDefined();
  const scratch = path.join(app.dataFolder, "modules", "teamrun", "scratch", String(chatId));
  mkdirSync(path.join(scratch, "builds"), { recursive: true });
  writeFileSync(path.join(scratch, "builds", "map.bin"), Buffer.alloc(3 * KILOBYTE));
  writeFileSync(path.join(scratch, "notes.md"), Buffer.alloc(KILOBYTE));
  const dialog = page.locator("nol-teamrun-scratch-dialog");
  const items = dialog.locator(".nol-teamrun-scratch-item .nol-teamrun-scratch-label");
  const close = dialog.getByRole("button", { name: "Close", exact: true }).last();

  const earlier = await page.locator(".nol-teamrun-folders").filter({ visible: true }).elementHandle();
  await page.getByRole("treeitem", { name: new RegExp(CHAT, "u") }).first().click({ timeout: 60_000 });
  await earlier.waitForElementState("hidden", { timeout: 60_000 });
  const panel = page.getByRole("tabpanel", { name: CHAT, exact: true });
  await panel.locator(".nol-teamrun-folders").filter({ visible: true }).click({ timeout: 60_000 });
  await expect(page.locator(".nol-teamrun-scratch-folder .nol-menu-item-description")).toHaveText("4 KB in 2 items");
  await page.getByRole("menuitem", { name: "Show contents…", exact: true }).click();
  await expect(items).toHaveText(["builds", "notes.md"]);
  await close.click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, SCRATCH_PAGE);
  const row = page.locator("nol-settings-page-host .nol-teamrun-scratch-chat", { hasText: CHAT });
  await expect(row.locator(".nol-teamrun-scratch-chat-size")).toHaveText("4 KB", { timeout: 30_000 });
  await expect(row.locator(".nol-teamrun-scratch-chat-place")).toHaveText("site");
  await row.getByRole("button").click();
  await expect(items).toHaveText(["builds", "notes.md"]);
  await close.click();
  await expect(dialog).toBeHidden();

  expect(app.unexpectedFailures).toEqual([]);
});
