/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { BlockedWindow } from "./fixtures/blocked-window.ts";
import { SavedDrafts } from "./fixtures/saved-drafts.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const QUESTION: string = "This window hasn’t finished saving. Closing now may lose unsaved text. Keep open,Close anyway";
const TEXT: string = "Not saved anywhere else yet";
const LONGEST_WAIT: number = 30_000;
const FREEZE: string = path.join(import.meta.dirname, "fixtures", "runtime-freeze.ts");

test.describe("a window that stopped answering", () => {
  for (const isQuitting of [false, true]) {
    const action = isQuitting ? "quitting" : "closing";

    test(`checks unsaved and saved text when ${action} a window that stopped answering`, async ({ app }) => {
      const page = await app.openChatAsync();
      const drafts = new SavedDrafts(app);

      await test.step(`asks at ${action} before the message box's unsaved text is lost, and Keep open keeps the window and its text`, async () => {
        const blocked = await BlockedWindow.blockAsync(app.electronApp, TEXT);

        await blocked.closeAsync(isQuitting);

        await expect.poll(async () => (await blocked.askedAsync()).filter(t => t === QUESTION), { timeout: LONGEST_WAIT }).toEqual([QUESTION]);
        expect(await blocked.openWindowsAsync()).toBe(1);
        expect(drafts.all()).toEqual([]);
        await blocked.releaseAsync();
        await expect(app.composer).toHaveValue(TEXT);
        await expect.poll(() => drafts.countOf(TEXT), { timeout: LONGEST_WAIT }).toBe(1);
        expect(app.unexpectedFailures).toEqual([]);
      });

      await test.step(`closes without a question at ${action} once the message box's text is saved`, async () => {
        await app.composer.fill("");
        await expect.poll(() => drafts.countOf(TEXT), { timeout: LONGEST_WAIT }).toBe(0);
        await app.composer.fill(TEXT);
        await expect.poll(() => drafts.countOf(TEXT), { timeout: LONGEST_WAIT }).toBe(1);
        await page.reload();
        await expect(app.composer).toHaveValue(TEXT, { timeout: 60_000 });
        const blocked = await BlockedWindow.blockAsync(app.electronApp, null);
        const closed = page.waitForEvent("close", { timeout: LONGEST_WAIT });

        await blocked.closeAsync(isQuitting);

        await closed;
        expect(app.unexpectedFailures).toEqual([]);
      });
    });
  }
});

test("an unsent message is back in its chat, once, after Quit now while the runtime doesn't answer", async ({ app }) => {
  const frozen = path.join(app.work, "frozen");
  const variables = { TEAMRUN_RUNTIME_FREEZE_FILE: frozen };
  const page = await app.openChatAsync(variables, [FREEZE]);
  const drafts = new SavedDrafts(app);
  await app.composer.fill("Not saved");
  await expect.poll(() => drafts.countOf("Not saved"), { timeout: LONGEST_WAIT }).toBe(1);
  writeFileSync(frozen, "");
  await expect.poll(() => existsSync(`${frozen}.frozen`), { timeout: LONGEST_WAIT }).toBe(true);
  await app.composer.fill(TEXT);

  await app.electronApp.evaluate(({ app: electron }) => {
    setImmediate(() => electron.quit());
  });
  const notice = page.getByRole("dialog", { name: "TeamRun can't quit yet" });
  await expect(notice.locator(".nol-quit-text")).toHaveText(["It's very busy and hasn't saved everything.",
    "You can wait, or quit now. Work that is still running stops.", /^Your unsent message in “.+” is kept for next time\.$/], { timeout: LONGEST_WAIT });
  await notice.getByRole("button", { name: "Quit now" }).click();
  expect(await app.waitForExitAsync()).toBe(0);
  rmSync(frozen);

  await app.startAsync(variables, [FREEZE]);
  await app.page.getByRole("tree", { name: "Chats" }).getByRole("treeitem").click({ timeout: 60_000 });
  await expect(app.composer).toHaveValue(TEXT, { timeout: LONGEST_WAIT });
  await expect.poll(() => drafts.countOf(TEXT), { timeout: LONGEST_WAIT }).toBe(1);
});
