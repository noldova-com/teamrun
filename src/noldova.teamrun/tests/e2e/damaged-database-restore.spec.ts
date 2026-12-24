/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, readdirSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const DAILY: string = "teamrun-daily-";
const CHATS: readonly string[] = ["First chat", "Second chat"];

for (const [damage, breakFile] of [["a file cut to 60%", cutFile], ["a damaged page of messages", damagePage]] as const)
  test(`${damage} ends in a restore that brings every chat of the backup back`, async ({ app }) => {
    test.setTimeout(600_000);
    const module = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
    const backups = path.join(app.dataFolder, "backups");
    const listDaily = (): readonly string[] => readdirSync(backups).filter(t => t.startsWith(DAILY));
    const quitAsync = async (): Promise<void> => {
      expect(app.quit()).toContain("\"outcome\":\"Quit\"");
      expect(await app.waitForExitAsync()).toBe(0);
    };

    const first = await app.openChatAsync();
    for (const [index, chat] of CHATS.entries()) {
      if (index > 0) {
        await first.locator("nol-teamrun-projects-view").getByRole("button", { name: "New chat", exact: true }).click();
        const panel = first.getByRole("tabpanel", { name: "New chat" });
        await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeVisible({ timeout: 60_000 });
      }
      await app.sendAsync(`${CodexDouble.REPLY_PREFIX}${chat} is kept`);
      await expect.poll(() => listAnswered(module).length, TeamRunApp.pollOf(120_000)).toBe(2 * (index + 1));
    }
    const answered = listAnswered(module);
    await quitAsync();
    for (const name of listDaily())
      rmSync(path.join(backups, name));
    await app.startAsync();
    await expect.poll(() => listDaily().filter(t => t.endsWith(".sqlite")).length, TeamRunApp.pollOf(120_000)).toBe(1);
    await quitAsync();
    breakFile(module);

    const page = await app.startAsync();
    const row = page.locator(".nol-notifications-row").filter({ hasText: "TeamRun's database is damaged" });
    const dialog = page.getByRole("dialog", { name: "Restore TeamRun?" });
    await expect(page.locator("nol-notifications .nol-notifications-item")).toContainText("1", { timeout: 60_000 });
    await page.locator("nol-notifications .nol-notifications-item").click();
    await row.getByRole("button", { name: "Restore the backup", exact: true }).click({ timeout: 60_000 });
    await dialog.getByRole("button", { name: "Restore", exact: true }).click();

    await expect(dialog).toHaveCount(0, { timeout: 120_000 });
    await expect(page.locator(".nol-teamrun-conversation-row")).toHaveCount(CHATS.length, { timeout: 120_000 });
    for (const [index, chat] of CHATS.toReversed().entries()) {
      await page.getByRole("tree", { name: "Chats" }).locator(".nol-teamrun-conversation-title").nth(index).click();
      await expect(page.locator("nol-teamrun-history-message").getByText(`${chat} is kept`, { exact: true })).toBeVisible({ timeout: 60_000 });
    }
    expect(listAnswered(module)).toEqual(answered);
  });

function listAnswered(file: string): readonly string[] {
  const database = new DatabaseSync(file, { timeout: 5_000 });
  try {
    return database.prepare("SELECT id, json FROM messages WHERE status = 'Completed' ORDER BY id").all().map(t => `${String(t["id"])} ${String(t["json"])}`);
  }
  finally {
    database.close();
  }
}

function cutFile(file: string): void {
  truncateSync(file, Math.floor(statSync(file).size * 0.6));
}

function damagePage(file: string): void {
  const database = new DatabaseSync(file);
  let page = 0;
  let size = 0;
  try {
    page = Number(database.prepare("SELECT rootpage FROM sqlite_schema WHERE type = 'table' AND name = 'messages'").get()?.["rootpage"]);
    size = Number(database.prepare("PRAGMA page_size").get()?.["page_size"]);
  }
  finally {
    database.close();
  }
  expect(page).toBeGreaterThan(1);
  const bytes = readFileSync(file);
  bytes.fill(0xff, (page - 1) * size, page * size);
  writeFileSync(file, bytes);
}
