/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { type ElectronApplication, expect } from "playwright/test";

import { BlockedWindow } from "./fixtures/blocked-window.ts";
import { type TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const QUESTION: string = "This window hasn’t finished saving. Closing now may lose unsaved text. Keep open,Close anyway";
const TEXT: string = "Not saved anywhere else yet";
const LONGEST_WAIT: number = 30_000;

function storedDrafts(app: TeamRunApp): readonly string[] {
  const database = new DatabaseSync(path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite"), { timeout: 5_000 });
  try {
    return database.prepare("SELECT json FROM drafts").all().map(t => String(t["json"]));
  }
  finally {
    database.close();
  }
}

function openWindowsAsync(application: ElectronApplication): Promise<number> {
  return application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
}

test.describe("a window that stopped answering", () => {
  for (const isQuitting of [false, true]) {
    const action = isQuitting ? "quitting" : "closing";

    test(`asks at ${action} before the message box's unsaved text is lost, and Keep open keeps the window and its text`, async ({ app }) => {
      await app.openChatAsync();
      const application = app.electronApp;
      const blocked = await BlockedWindow.blockAsync(application, TEXT);

      await blocked.closeAsync(isQuitting);

      await expect.poll(async () => (await blocked.askedAsync()).filter(t => t === QUESTION), { timeout: LONGEST_WAIT }).toEqual([QUESTION]);
      expect(await openWindowsAsync(application)).toBe(1);
      expect(storedDrafts(app)).toEqual([]);
      await blocked.releaseAsync();
      await expect(app.composer).toHaveValue(TEXT);
      await expect.poll(() => storedDrafts(app).filter(t => t.includes(TEXT)).length, { timeout: LONGEST_WAIT }).toBe(1);
      expect(app.unexpectedFailures).toEqual([]);
    });

    test(`closes without a question at ${action} once the message box's text is saved`, async ({ app }) => {
      const page = await app.openChatAsync();
      await app.composer.fill(TEXT);
      await expect.poll(() => storedDrafts(app).filter(t => t.includes(TEXT)).length, { timeout: LONGEST_WAIT }).toBe(1);
      await page.reload();
      await expect(app.composer).toHaveValue(TEXT, { timeout: 60_000 });
      const blocked = await BlockedWindow.blockAsync(app.electronApp, null);
      const closed = page.waitForEvent("close", { timeout: LONGEST_WAIT });

      await blocked.closeAsync(isQuitting);

      await closed;
      expect(app.unexpectedFailures).toEqual([]);
    });
  }
});
