/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { ChatDocks } from "./fixtures/chat-docks.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const PLANS: string = "view/teamrun.plan";
const EXPLORER: string = "view/teamrun.projects";
const CHANGES: string = "view/teamrun.changes";

test("a chat's terminal the person moves to the right dock is still there, beside Plans, after the person opens another chat and comes back, and the bottom dock the person collapsed stays collapsed to its strip",
  async ({ app }, testInfo) => {
    const { page, shell, tab } = await ChatDocks.openTerminalAsync(app);
    const title = await ChatDocks.shownChatOfAsync(page);
    ChatDocks.createOtherChat(app);

    await ChatDocks.dragAsync(page, tab, ChatDocks.viewTabOf(page, PLANS));
    await expect.poll(() => ChatDocks.placeOfAsync(tab), TeamRunApp.pollOf(30_000)).toEqual({ side: "Right", tabs: expect.arrayContaining([PLANS]) });
    await ChatDocks.collapseDockAsync(page, "Bottom");
    await ChatDocks.showChatAsync(page, ChatDocks.OTHER_CHAT);
    await expect(tab).toBeHidden({ timeout: 30_000 });
    expect(await ChatDocks.isCollapsedAsync(page, "Bottom")).toBe(true);
    await ChatDocks.showChatAsync(page, title);

    await expect(tab).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => [await ChatDocks.placeOfAsync(tab), await ChatDocks.isCollapsedAsync(page, "Bottom")], TeamRunApp.pollOf(30_000))
      .toEqual([{ side: "Right", tabs: expect.arrayContaining([PLANS]) }, true]);
    await expect(page.locator("nol-tab-group[data-side='Bottom']")).toHaveCount(0);
    await testInfo.attach("terminal-in-right-dock", { body: await page.screenshot(), contentType: "image/png" });
    expect(TeamRunApp.isRunning(shell)).toBe(true);
    await ChatDocks.quitAsync(app, [shell]);
  });

test("a chat's Edited files view the person moves to the left dock is still there, beside Explorer, after the person opens another chat and comes back, and the right dock the person collapsed stays collapsed to its strip",
  async ({ app }, testInfo) => {
    const page = await app.openChatAsync();
    const title = await ChatDocks.shownChatOfAsync(page);
    ChatDocks.createOtherChat(app);
    const changes = ChatDocks.viewTabOf(page, CHANGES);

    await ChatDocks.dockOf(page, "Bottom").locator(`.nol-dock-strip-view[data-view='${CHANGES}']`).click();
    await expect(changes).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
    await ChatDocks.dragAsync(page, changes, ChatDocks.viewTabOf(page, EXPLORER));
    await expect.poll(() => ChatDocks.placeOfAsync(changes), TeamRunApp.pollOf(30_000)).toEqual({ side: "Left", tabs: expect.arrayContaining([EXPLORER]) });
    await ChatDocks.viewTabOf(page, EXPLORER).click();
    await expect(ChatDocks.viewTabOf(page, EXPLORER)).toHaveAttribute("aria-selected", "true");
    await ChatDocks.collapseDockAsync(page, "Right");
    await ChatDocks.showChatAsync(page, ChatDocks.OTHER_CHAT);
    await ChatDocks.showChatAsync(page, title);

    await expect(changes).toBeAttached({ timeout: 30_000 });
    await expect.poll(async () => [await ChatDocks.placeOfAsync(changes), await ChatDocks.isCollapsedAsync(page, "Right")], TeamRunApp.pollOf(30_000))
      .toEqual([{ side: "Left", tabs: expect.arrayContaining([EXPLORER]) }, true]);
    await expect(page.locator("nol-tab-group[data-side='Right']")).toHaveCount(0);
    await testInfo.attach("changes-in-left-dock", { body: await page.screenshot(), contentType: "image/png" });
    await ChatDocks.quitAsync(app, []);
  });
