/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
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

test("Settings lists the files in the data folder that no chat uses, shows them, asks before they move and leaves them when the answer is no", async ({ app }) => {
  const data = path.join(app.dataFolder, "modules", "teamrun");
  const picture = path.join(data, "attachments", "0d7c5c1e-5f0a-4c53-9d0e-0a6a4c1f7b12.png");
  const left = path.join(data, "chats", "0d7c5c1e-5f0a-4c53-9d0e-0a6a4c1f7b11");
  mkdirSync(path.dirname(picture), { recursive: true });
  mkdirSync(left, { recursive: true });
  writeFileSync(picture, Buffer.alloc(2 * KILOBYTE));
  writeFileSync(path.join(left, "plan.md"), Buffer.alloc(KILOBYTE));
  writeFileSync(path.join(left, "site.html"), Buffer.alloc(3 * KILOBYTE));
  const trash = process.platform === "win32" ? "Recycle Bin" : "Trash";
  const page = await app.openChatAsync();
  const dialog = page.locator("nol-teamrun-scratch-dialog");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, SCRATCH_PAGE);
  const unused = page.locator("nol-settings-page-host nol-teamrun-unused-files");
  await expect(unused.locator(".nol-teamrun-unused-row .nol-teamrun-scratch-chat-title")).toHaveText(["Message files", "Work folders"], { timeout: 30_000 });
  await expect(unused.locator(".nol-teamrun-scratch-chat-size")).toHaveText(["2 KB", "4 KB"]);
  await expect(unused.locator(".nol-teamrun-scratch-total")).toHaveText("6 KB in 3 files");
  await unused.getByRole("button", { name: /Show contents….*Work folders|Work folders.*Show contents…/u }).click();
  await expect(dialog.locator(".nol-teamrun-scratch-item .nol-teamrun-scratch-label")).toHaveText([path.basename(left)]);
  await dialog.getByRole("button", { name: /^Move all/u }).click();
  const question = page.getByRole("dialog", { name: `Move 2 files to the ${trash}?` });
  await expect(question).toContainText("They may be all that is left of a chat.");
  await question.locator(".nol-teamrun-cancel").click();
  await expect(question).toBeHidden();
  await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(dialog).toBeHidden();

  expect([existsSync(picture), existsSync(path.join(left, "plan.md"))]).toEqual([true, true]);
  expect(app.unexpectedFailures).toEqual([]);
});
