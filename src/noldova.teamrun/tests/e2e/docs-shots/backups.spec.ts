/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsWindow } from "../fixtures/docs-window.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Backups {
  private static readonly DAILY: string = "teamrun-daily-";
  private static readonly DATABASE_ENDING: string = ".sqlite";
  private static readonly HEADER: number = 16;

  public static count(app: TeamRunApp): number {
    return Backups.list(app).filter(t => t.endsWith(Backups.DATABASE_ENDING)).length;
  }

  public static clear(app: TeamRunApp): void {
    for (const name of Backups.list(app))
      rmSync(path.join(Backups.folderOf(app), name));
  }

  public static damage(app: TeamRunApp): void {
    const file = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
    const bytes = readFileSync(file);
    bytes.fill(0xff, 0, Backups.HEADER);
    writeFileSync(file, bytes);
  }

  public static async quitAsync(app: TeamRunApp): Promise<void> {
    expect(app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);
  }

  private static list(app: TeamRunApp): readonly string[] {
    return readdirSync(Backups.folderOf(app)).filter(t => t.startsWith(Backups.DAILY));
  }

  private static folderOf(app: TeamRunApp): string {
    return path.join(app.dataFolder, "backups");
  }
}

test("the settings and troubleshooting pages' shots of the daily backup: its row in Settings, and the card that offers to restore it", async ({ app }) => {
  test.setTimeout(600_000);
  const scene = new DocsScene();
  const first = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  await DocsTeam.seedAsync(app, first, scene);
  await ChatDocks.collapseDockAsync(first, "Left");
  await ChatDocks.collapseDockAsync(first, "Right");
  await Backups.quitAsync(app);
  Backups.clear(app);

  const page = await app.startAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  await expect.poll(() => Backups.count(app), TeamRunApp.pollOf(120_000)).toBe(1);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "TeamRun");
  const daily = page.locator("[data-setting='teamrun.dailyBackup']");
  await expect(daily.locator(".nol-setting-row-note")).toContainText("Last backup: ", { timeout: 60_000 });
  await DocsWindow.fitColumnAsync(app, daily);
  await DocsShot.takeAsync(page, "settings-daily-backup", daily);
  await Backups.quitAsync(app);
  Backups.damage(app);

  const damaged = await app.startAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  await expect(ChatDocks.dockOf(damaged, "Left")).toHaveClass(/\bnol-dock-collapsed\b/u, { timeout: 60_000 });
  await ChatDocks.expandDockAsync(damaged, "Left");
  await damaged.getByRole("button", { name: "Maximize the left dock", exact: true }).click();
  const card = damaged.locator("nol-module-failure-card:visible").first();
  await expect(card.getByRole("button", { name: /^Restore the backup of .*\d/u })).toBeVisible({ timeout: 60_000 });
  await DocsWindow.fitColumnAsync(app, card);
  await DocsShot.takeAsync(damaged, "troubleshooting-restore-backup", card);
});
