/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { type Locator, type Page, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { PowershellCommands } from "./fixtures/powershell-commands.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

interface ITabPlace {
  readonly side: string | null;
  readonly tabs: readonly (string | null)[];
}

const OTHER_CHAT: string = "Other work";
const PLANS: string = "view/teamrun.plan";
const EXPLORER: string = "view/teamrun.projects";
const CHANGES: string = "view/teamrun.changes";

const writePidOf = (file: string): string => process.platform === "win32" ? PowershellCommands.write(file, "$PID") : `echo $$ > ${file}`;

const dockTabsOf = (page: Page): Locator =>
  page.getByRole("tablist").filter({ has: page.getByRole("tab", { name: "Activity" }) }).getByRole("tab");

const terminalTabsOf = (page: Page): Locator => dockTabsOf(page).filter({ hasNotText: /Activity|Changes/ });

const viewTabOf = (page: Page, key: string): Locator => page.locator(`nol-tab[data-tab-key='${key}']`);

const dockOf = (page: Page, side: string): Locator => page.locator(`nol-dock[data-side='${side}']`);

const placeOf = (tab: Locator): Promise<ITabPlace> => tab.evaluate((element): ITabPlace => {
  const group = element.closest("nol-tab-group");
  return { side: group?.getAttribute("data-side") ?? null, tabs: [...group?.querySelectorAll("nol-tab") ?? []].map(t => t.getAttribute("data-tab-key")) };
});

const shownChatOf = async (page: Page): Promise<string> =>
  (await page.locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").innerText()).trim();

const openTerminalAsync = async (app: TeamRunApp): Promise<{ readonly page: Page; readonly shell: number; readonly tab: Locator }> => {
  const shellFile = app.pidFile("shell");
  const page = await app.openChatAsync();
  await app.sendAsync(`${CodexDouble.RUN_PREFIX}${writePidOf(shellFile)}`);

  for (const tool of ["terminal_open", "terminal_run"]) {
    await page.getByRole("button", { name: /^Allow/ }).first().click({ timeout: 60_000 });
    await expect.poll(() => existsSync(app.codexLog) && readFileSync(app.codexLog, "utf8").includes(`${tool}: `), TeamRunApp.pollOf(30_000)).toBe(true);
  }
  await expect(page.getByText(/^Worked for /).first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => TeamRunApp.readPid(shellFile), TeamRunApp.pollOf(30_000)).not.toBeNull();
  const found = terminalTabsOf(page).first();
  await expect(found).toBeVisible({ timeout: 30_000 });
  const name = await found.getAttribute("aria-label") ?? "";
  expect(name).not.toBe("");
  const shell = TeamRunApp.readPid(shellFile) ?? 0;
  expect(TeamRunApp.isRunning(shell)).toBe(true);
  return { page, shell, tab: page.getByRole("tab", { name, exact: true }) };
};

const createOtherChat = (app: TeamRunApp): void => {
  const folder = path.join(app.work, "other");
  mkdirSync(folder);
  const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
  const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
  expect(projectId, opened).toBeDefined();
  app.run(["teamrun", "new-chat", String(projectId), "--title", OTHER_CHAT, "--json"]);
};

const showChatAsync = async (page: Page, title: string): Promise<void> => {
  await page.getByRole("tree").locator(".nol-teamrun-conversation-title", { hasText: title }).first().click({ timeout: 60_000 });
  await expect(page.getByRole("tab", { name: title, exact: true })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
};

const dragAsync = async (page: Page, tab: Locator, after: Locator): Promise<void> => {
  const from = await tab.boundingBox();
  const to = await after.boundingBox();
  if (Object.isNull(from) || Object.isNull(to))
    throw new Error("The dragged tab or the tab it goes after isn't shown.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(to.x + to.width - 4, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(tab).toBeFocused();
};

const collapseDockAsync = async (page: Page, side: string): Promise<void> => {
  const dock = dockOf(page, side);
  await expect(dock).not.toHaveClass(/\bnol-dock-collapsed\b/);
  await page.keyboard.press("ControlOrMeta+Shift+KeyP");
  const search = page.getByRole("combobox", { name: /^Search / });
  await expect(search).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(`Show or hide the ${side.toLowerCase()} dock`);
  await expect(page.getByRole("option").first()).toHaveAttribute("data-item", `desktop.commands/desktop.toggle${side}Dock`);
  await page.keyboard.press("Enter");
  await expect(search).toBeHidden();
  await expect(dock).toHaveClass(/\bnol-dock-collapsed\b/);
  await expect(dock.locator(".nol-dock-strip-view").first()).toBeVisible();
};

const isCollapsedAsync = async (page: Page, side: string): Promise<boolean> =>
  await dockOf(page, side).evaluate(t => t.classList.contains("nol-dock-collapsed")) && await dockOf(page, side).locator(".nol-dock-strip-view").count() > 0;

const quitAsync = async (app: TeamRunApp, pids: readonly number[]): Promise<void> => {
  const runtime = app.runtimeProcesses();
  expect(runtime.map(t => t.name)).not.toEqual([]);
  const known = new Set(runtime.map(t => t.pid));
  const started = [...pids.map(t => TeamRunApp.processOf(t)).filter(t => t !== null).filter(t => !known.has(t.pid)), ...runtime];
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  try {
    await expect.poll(() => TeamRunApp.aliveOf(started).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
  }
  finally {
    TeamRunApp.stopAlive(started);
  }
  expect(app.unexpectedFailures).toEqual([]);
};

test("a chat's terminal the person moves to the right dock is still there, beside Plans, after the person opens another chat and comes back, and the bottom dock the person collapsed stays collapsed to its strip",
  async ({ app }, testInfo) => {
    const { page, shell, tab } = await openTerminalAsync(app);
    const title = await shownChatOf(page);
    createOtherChat(app);

    await dragAsync(page, tab, viewTabOf(page, PLANS));
    await expect.poll(() => placeOf(tab), TeamRunApp.pollOf(30_000)).toEqual({ side: "Right", tabs: expect.arrayContaining([PLANS]) });
    await collapseDockAsync(page, "Bottom");
    await showChatAsync(page, OTHER_CHAT);
    await expect(tab).toBeHidden({ timeout: 30_000 });
    expect(await isCollapsedAsync(page, "Bottom")).toBe(true);
    await showChatAsync(page, title);

    await expect(tab).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => [await placeOf(tab), await isCollapsedAsync(page, "Bottom")], TeamRunApp.pollOf(30_000))
      .toEqual([{ side: "Right", tabs: expect.arrayContaining([PLANS]) }, true]);
    await expect(page.locator("nol-tab-group[data-side='Bottom']")).toHaveCount(0);
    await testInfo.attach("terminal-in-right-dock", { body: await page.screenshot(), contentType: "image/png" });
    expect(TeamRunApp.isRunning(shell)).toBe(true);
    await quitAsync(app, [shell]);
  });

test("a chat's Changes view the person moves to the left dock is still there, beside Explorer, after the person opens another chat and comes back, and the right dock the person collapsed stays collapsed to its strip",
  async ({ app }, testInfo) => {
    const page = await app.openChatAsync();
    const title = await shownChatOf(page);
    createOtherChat(app);
    const changes = viewTabOf(page, CHANGES);

    await dockOf(page, "Bottom").locator(`.nol-dock-strip-view[data-view='${CHANGES}']`).click();
    await expect(changes).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
    await dragAsync(page, changes, viewTabOf(page, EXPLORER));
    await expect.poll(() => placeOf(changes), TeamRunApp.pollOf(30_000)).toEqual({ side: "Left", tabs: expect.arrayContaining([EXPLORER]) });
    await viewTabOf(page, EXPLORER).click();
    await expect(viewTabOf(page, EXPLORER)).toHaveAttribute("aria-selected", "true");
    await collapseDockAsync(page, "Right");
    await showChatAsync(page, OTHER_CHAT);
    await showChatAsync(page, title);

    await expect(changes).toBeAttached({ timeout: 30_000 });
    await expect.poll(async () => [await placeOf(changes), await isCollapsedAsync(page, "Right")], TeamRunApp.pollOf(30_000))
      .toEqual([{ side: "Left", tabs: expect.arrayContaining([EXPLORER]) }, true]);
    await expect(page.locator("nol-tab-group[data-side='Right']")).toHaveCount(0);
    await testInfo.attach("changes-in-left-dock", { body: await page.screenshot(), contentType: "image/png" });
    await quitAsync(app, []);
  });
