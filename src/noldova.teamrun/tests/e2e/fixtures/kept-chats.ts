/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { type Page, expect } from "playwright/test";

import { CodexDouble } from "./codex-double.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

export class KeptChats {
  private static readonly CHATS: readonly string[] = ["First chat", "Second chat"];
  private static readonly DAILY: string = "teamrun-daily-";
  public readonly file: string;
  public readonly backups: string;
  private readonly app: TeamRunApp;

  public constructor(app: TeamRunApp) {
    this.app = app;
    this.file = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
    this.backups = path.join(app.dataFolder, "backups");
  }

  public async addAsync(): Promise<void> {
    const page = await this.app.openChatAsync();
    for (const [index, chat] of KeptChats.CHATS.entries()) {
      if (index > 0) {
        await page.locator("nol-teamrun-projects-view").getByRole("button", { name: "New chat", exact: true }).click();
        const panel = page.getByRole("tabpanel", { name: "New chat" });
        await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeVisible({ timeout: 60_000 });
      }
      await this.app.sendAsync(`${CodexDouble.REPLY_PREFIX}${chat} is kept`);
      await expect.poll(() => this.listAnswered().length, TeamRunApp.pollOf(120_000)).toBe(2 * (index + 1));
    }
    await this.quitAsync();
    for (const name of readdirSync(this.backups).filter(t => t.startsWith(KeptChats.DAILY)))
      rmSync(path.join(this.backups, name));
  }

  public async quitAsync(): Promise<void> {
    expect(this.app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await this.app.waitForExitAsync()).toBe(0);
  }

  public listBackups(): readonly string[] {
    return readdirSync(this.backups).filter(t => t.startsWith(KeptChats.DAILY) && t.endsWith(".sqlite"));
  }

  public backUpYesterday(): void {
    const stamp = new Date(Date.now() - 86_400_000).toISOString().replace(/[-:]|\.\d+/gu, "");
    this.change(t => t.prepare("VACUUM INTO ?").run(path.join(this.backups, `${KeptChats.DAILY}1-${stamp}.sqlite`)));
  }

  public listAnswered(): readonly string[] {
    const answered: string[] = [];
    this.change(t => {
      for (const row of t.prepare("SELECT id, json FROM messages WHERE status = 'Completed' ORDER BY id").all())
        answered.push(`${String(row["id"])} ${String(row["json"])}`);
    });
    return answered;
  }

  public change(work: (database: DatabaseSync) => void): void {
    const database = new DatabaseSync(this.file, { timeout: 5_000 });
    try {
      work(database);
    }
    finally {
      database.close();
    }
  }

  public async expectShownAsync(page: Page): Promise<void> {
    await expect(page.locator(".nol-teamrun-conversation-row")).toHaveCount(KeptChats.CHATS.length, { timeout: 120_000 });
    for (const [index, chat] of KeptChats.CHATS.toReversed().entries()) {
      await page.getByRole("tree", { name: "Chats" }).locator(".nol-teamrun-conversation-title").nth(index).click();
      await expect(page.locator("nol-teamrun-history-message").getByText(`${chat} is kept`, { exact: true })).toBeVisible({ timeout: 60_000 });
    }
  }
}
