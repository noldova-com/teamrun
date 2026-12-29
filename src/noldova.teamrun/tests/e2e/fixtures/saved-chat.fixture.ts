/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { SavedWork } from "./saved-work.ts";
import { TeamRunApp, test as base } from "./teamrun-app.fixture.ts";
import type { ISavedChatFixtures } from "../interfaces/i-saved-chat-fixtures.ts";

export class ChatRows {
  private readonly file: string;

  public constructor(app: TeamRunApp) {
    this.file = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  }

  public open(): DatabaseSync {
    return new DatabaseSync(this.file, { timeout: 5_000 });
  }

  public read(): Record<string, unknown>[] {
    const database = this.open();
    try {
      return database.prepare("SELECT id, chatId, sequence, status, json, createdAt, updatedAt FROM messages ORDER BY sequence").all();
    }
    finally {
      database.close();
    }
  }
}

export const test = base.extend<object, ISavedChatFixtures>({
  savedChat: [async ({}, use) => {
    const saved = new SavedWork();
    try {
      await new TeamRunApp().runAsync(base.info(), async app => {
        const rows = new ChatRows(app);
        await app.openChatAsync();
        await app.sendAsync("Hello");
        await expect.poll(() => rows.read().filter(t => t["status"] === "Completed").length, { timeout: 120_000 }).toBe(2);
        expect(app.quit()).toContain("\"outcome\":\"Quit\"");
        expect(await app.waitForExitAsync()).toBe(0);
        expect(app.unexpectedFailures).toEqual([]);
      }, saved);
      await use(saved);
    }
    finally {
      saved.remove();
    }
  }, { scope: "worker", timeout: 300_000 }],
  savedWork: async ({ savedChat }, use) => use(savedChat)
});
