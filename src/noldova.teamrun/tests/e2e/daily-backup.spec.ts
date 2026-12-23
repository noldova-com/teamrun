/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { type Page, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
const DAILY: string = "teamrun-daily-";
const NOTE: RegExp = /^Last backup: .*\d:\d{2}.*, \d+(?:\.\d)? [KM]B\.$/u;

test("the daily backup shows when it was made, and restores the chats when the database is damaged", async ({ app }, testInfo) => {
  test.setTimeout(600_000);
  const module = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  const backups = path.join(app.dataFolder, "backups");
  const quitAsync = async (): Promise<void> => {
    expect(app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);
  };
  const countAnswered = (): number => {
    const database = new DatabaseSync(module, { timeout: 5_000 });
    try {
      return database.prepare("SELECT id FROM messages WHERE status = 'Completed'").all().length;
    }
    finally {
      database.close();
    }
  };
  const shootAsync = async (page: Page, name: string, look: string): Promise<void> =>
    testInfo.attach(`daily-backup-${name}-${look}`, { body: await page.screenshot(), contentType: "image/png" });

  await app.openChatAsync();
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Kept in the backup`);
  await expect.poll(countAnswered, { timeout: 120_000 }).toBe(2);
  await quitAsync();
  for (const name of readdirSync(backups).filter(t => t.startsWith(DAILY)))
    rmSync(path.join(backups, name));

  const page = await app.startAsync();
  await expect.poll(() => readdirSync(backups).filter(t => t.startsWith(DAILY) && t.endsWith(".sqlite")).length, { timeout: 120_000 }).toBe(1);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "TeamRun");
  const daily = page.locator("[data-setting='teamrun.dailyBackup']");
  await daily.scrollIntoViewIfNeeded();
  await expect(daily.getByRole("checkbox")).toBeChecked();
  await expect(daily.locator(".nol-setting-row-note")).toHaveText(NOTE, { timeout: 60_000 });
  await expect(page.locator("[data-setting='teamrun.backupsFolder']").getByRole("button", { name: "Show in folder", exact: true })).toBeVisible();
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await shootAsync(page, "setting", look);
  }
  await page.emulateMedia({ colorScheme: null });
  await quitAsync();
  const bytes = readFileSync(module);
  bytes.fill(0xff, 0, 16);
  writeFileSync(module, bytes);

  const damaged = await app.startAsync();
  const card = damaged.locator("nol-module-failure-card").first();
  const dialog = damaged.getByRole("dialog", { name: "Restore TeamRun?" });
  const restore = card.getByRole("button", { name: /^Restore the backup of .*\d/u });
  const row = damaged.locator(".nol-notifications-row").filter({ hasText: "TeamRun's database is damaged" });
  await expect(restore).toBeVisible({ timeout: 60_000 });
  for (const look of LOOKS) {
    await damaged.emulateMedia({ colorScheme: look });
    await shootAsync(damaged, "card", look);
    await damaged.locator("nol-notifications .nol-notifications-item").click();
    await expect(row).toBeVisible();
    await shootAsync(damaged, "notice", look);
    await row.getByRole("button", { name: "Restore the backup", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await shootAsync(damaged, "question", look);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  await damaged.emulateMedia({ colorScheme: null });
  await restore.click();
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();

  await expect(card).toHaveCount(0, { timeout: 120_000 });
  await damaged.getByRole("tree", { name: "Chats" }).getByRole("treeitem").click();
  await expect(damaged.getByText("Kept in the backup").first()).toBeVisible({ timeout: 60_000 });
  expect(countAnswered()).toBe(2);
  await shootAsync(damaged, "restored", "light");
});
