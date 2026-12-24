/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { FileDamage } from "./fixtures/file-damage.ts";
import { KeptChats } from "./fixtures/kept-chats.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

for (const damage of FileDamage.KINDS)
  test(`${damage.title} ends in a restore that brings every chat of the backup back`, async ({ app }) => {
    test.setTimeout(600_000);
    const chats = new KeptChats(app);
    await chats.addAsync();
    const answered = chats.listAnswered();
    await app.startAsync();
    await expect.poll(() => chats.listBackups().length, TeamRunApp.pollOf(120_000)).toBe(1);
    await chats.quitAsync();
    damage.breakFile(chats.file);

    const page = await app.startAsync();
    const row = page.locator(".nol-notifications-row").filter({ hasText: "TeamRun's database is damaged" });
    const dialog = page.getByRole("dialog", { name: "Restore TeamRun?" });
    await expect(page.locator("nol-notifications .nol-notifications-item")).toContainText("1", { timeout: 60_000 });
    await page.locator("nol-notifications .nol-notifications-item").click();
    await row.getByRole("button", { name: "Restore the backup", exact: true }).click({ timeout: 60_000 });
    await dialog.getByRole("button", { name: "Restore", exact: true }).click();

    await expect(dialog).toHaveCount(0, { timeout: 120_000 });
    await chats.expectShownAsync(page);
    expect(chats.listAnswered()).toEqual(answered);
  });

test("Restore the backup under a reply that failed on the damage brings every chat of the backup back", async ({ app }, testInfo) => {
  test.setTimeout(600_000);
  const chats = new KeptChats(app);
  await chats.addAsync();
  const answered = chats.listAnswered();
  const healthy = await app.startAsync();
  await expect.poll(() => chats.listBackups().length, TeamRunApp.pollOf(120_000)).toBe(1);
  await expect(healthy.getByRole("tree", { name: "Chats" }).locator(".nol-teamrun-conversation-title").first()).toBeVisible({ timeout: 60_000 });
  await healthy.locator("nol-notifications .nol-notifications-item").click();
  await healthy.getByRole("checkbox", { name: "Do not disturb" }).click();
  await expect(healthy.getByRole("checkbox", { name: "Do not disturb" })).toBeChecked();
  await chats.quitAsync();
  FileDamage.REPLIES.breakFile(chats.file);

  const page = await app.startAsync();
  await expect(page.locator("nol-notifications .nol-notifications-count")).toHaveText("1", { timeout: 60_000 });
  await page.getByRole("tree", { name: "Chats" }).locator(".nol-teamrun-conversation-title").first().click();
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Sent after the damage`);
  const reply = page.locator("nol-teamrun-history-message").filter({ hasText: "TeamRun's database is damaged" });
  const dialog = page.getByRole("dialog", { name: "Restore TeamRun?" });
  await expect(reply.getByRole("button", { name: "Restore the backup", exact: true })).toBeVisible({ timeout: 60_000 });
  await testInfo.attach("failed-reply", { body: await page.screenshot(), contentType: "image/png" });
  await reply.getByRole("button", { name: "Restore the backup", exact: true }).click();
  await dialog.getByRole("button", { name: "Restore", exact: true }).click();

  await expect(dialog).toHaveCount(0, { timeout: 120_000 });
  await chats.expectShownAsync(page);
  await page.getByRole("tree", { name: "Chats" }).locator(".nol-teamrun-conversation-title").first().click();
  await expect(page.getByText("Sent after the damage")).toHaveCount(0);
  expect(chats.listAnswered()).toEqual(answered);
  await testInfo.attach("restored", { body: await page.screenshot(), contentType: "image/png" });
});

test("a step that can't be read comes back from the older backup by itself, with every chat as it was", async ({ app }) => {
  test.setTimeout(600_000);
  const chats = new KeptChats(app);
  await chats.addAsync();
  const answered = chats.listAnswered();
  chats.backUpYesterday();
  chats.change(t => t.exec("UPDATE messages SET json = json_set(json, '$.details[0].kind', 'Unknown') WHERE json ->> '$.author' = 'Provider'"));
  expect(chats.listAnswered()).not.toEqual(answered);

  const page = await app.startAsync();

  await expect.poll(() => chats.listAnswered(), TeamRunApp.pollOf(180_000)).toEqual(answered);
  await chats.expectShownAsync(page);
  await expect(page.getByText("TeamRun can't read this step.")).toHaveCount(0);
});
