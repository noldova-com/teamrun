/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { StoredValues } from "@noldova/teamrun.core";
import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";
import { type Locator, type Page, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
const DAILY: string = "teamrun-daily-";
const DAY: number = 86_400_000;

test("older backups that have missing data are kept until the person lets them go, and one notice says that no new one is made", async ({ app }, testInfo) => {
  test.setTimeout(600_000);
  const module = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  const backups = path.join(app.dataFolder, "backups");
  const change = (file: string, work: (database: DatabaseSync) => void): void => {
    const database = new DatabaseSync(file, { timeout: 5_000 });
    try {
      work(database);
    }
    finally {
      database.close();
    }
  };
  const quitAsync = async (): Promise<void> => {
    expect(app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);
  };
  const countAnswered = (): number => {
    let count = 0;
    change(module, t => {
      count = t.prepare("SELECT id FROM messages WHERE status = 'Completed'").all().length;
    });
    return count;
  };
  const listDaily = (): readonly string[] => readdirSync(backups).filter(t => t.startsWith(DAILY) && t.endsWith(".sqlite"));
  const clearDaily = (): void => {
    for (const name of readdirSync(backups).filter(t => t.startsWith(DAILY)))
      rmSync(path.join(backups, name));
  };
  const keepOneOf = (whole: string, position: number, count: number): void => {
    const stamp = new Date(Date.now() - (count - position) * DAY - 1.5 * DAY).toISOString().replace(/[-:]|\.\d+/gu, "");
    const file = path.join(backups, `${DAILY}${position}-${stamp}.sqlite`);
    copyFileSync(whole, file);
    change(file, t => t.prepare("DELETE FROM messageContents WHERE id NOT IN (SELECT id FROM messageContents ORDER BY id LIMIT 1 OFFSET ?)").run(position - 1));
  };
  const shootAsync = async (shown: Page | Locator, name: string, look: string): Promise<void> =>
    testInfo.attach(`kept-backups-${name}-${look}`, { body: await shown.screenshot(), contentType: "image/png" });

  await app.openChatAsync();
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Kept in the backups`);
  await expect.poll(countAnswered, { timeout: 120_000 }).toBe(2);
  await quitAsync();
  clearDaily();
  const whole = path.join(app.dataFolder, "whole.sqlite");
  change(module, t => {
    addValues(t, 4);
    t.prepare("VACUUM INTO ?").run(whole);
    t.exec("DELETE FROM messageContents");
  });
  keepOneOf(whole, 1, 1);

  const page = await app.startAsync();
  const daily = page.locator("[data-setting='teamrun.dailyBackup']");
  const note = daily.locator(".nol-setting-row-note");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "TeamRun");
  await daily.scrollIntoViewIfNeeded();
  await expect(note).toContainText("is kept. The older backup takes ", { timeout: 120_000 });
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await shootAsync(page, "window", look);
    await shootAsync(daily, "one", look);
    await daily.getByRole("button", { name: "Let it go", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await shootAsync(dialog, "one-question", look);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(listDaily().length).toBe(2);
  await page.emulateMedia({ colorScheme: null });
  await quitAsync();
  clearDaily();
  change(module, t => t.exec("DELETE FROM messageContents"));
  for (const position of [1, 2, 3, 4])
    keepOneOf(whole, position, 4);

  const stopped = await app.startAsync();
  const row = stopped.locator(".nol-notifications-row").filter({ hasText: "No new backups are made" });
  const rowNote = stopped.locator("[data-setting='teamrun.dailyBackup'] .nol-setting-row-note");
  const letGo = stopped.locator("[data-setting='teamrun.dailyBackup']").getByRole("button", { name: "Let them go", exact: true });
  const question = stopped.getByRole("dialog");
  await stopped.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(stopped, "TeamRun");
  await rowNote.scrollIntoViewIfNeeded();
  await expect(rowNote).toContainText("so no new one is made. They take ", { timeout: 120_000 });
  await expect(rowNote).toContainText("Last backup: ");
  for (const look of LOOKS) {
    await stopped.emulateMedia({ colorScheme: look });
    await shootAsync(stopped.locator("[data-setting='teamrun.dailyBackup']"), "several", look);
    await shootAsync(stopped.locator(".nol-toast").filter({ hasText: "No new backups are made" }), "popup", look);
    await stopped.locator("nol-notifications .nol-notifications-item").click();
    await expect(row).toHaveCount(1);
    await shootAsync(row, "notice", look);
    await stopped.keyboard.press("Escape");
    await letGo.click();
    await expect(question.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await shootAsync(question, "several-question", look);
    await question.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(question).toHaveCount(0);
  }
  expect(listDaily().length).toBe(4);
  await letGo.click();
  await question.getByRole("button", { name: /^Delete \d backups$/u }).click();

  await expect(question).toHaveCount(0);
  await expect.poll(() => listDaily().length, { timeout: 60_000 }).toBeLessThan(4);
});

function addValues(database: DatabaseSync, count: number): void {
  const reply = database.prepare("SELECT id, json FROM messages WHERE status = 'Completed' ORDER BY sequence DESC LIMIT 1").get();
  const message = JSON.parse(String(reply?.["json"])) as { details: unknown[] };
  for (let i = 0; i < count; i++)
    message.details.push(new MessageDetail(100 + i, DetailKind.Command, `step ${i} `.repeat(800), null, "2026-12-20T10:00:00.000Z").toJson());
  const prepared = new StoredValues().prepare(JSON.stringify(message));
  database.prepare("UPDATE messages SET json = ?, storedLength = ? WHERE id = ?").run(prepared.json, prepared.storedLength, String(reply?.["id"]));
  for (const content of prepared.contents) {
    database.prepare("INSERT INTO messageContents (hash, length, data) VALUES (?, ?, unhex(?))").run(content.hash, content.length, content.data);
    database.prepare("INSERT INTO messageContentUses (messageId, contentId) SELECT ?, id FROM messageContents WHERE hash = ?").run(String(reply?.["id"]), content.hash);
  }
}
