/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { type Locator, type Page, expect } from "playwright/test";

import type { ITabPlace } from "../interfaces/i-tab-place.ts";
import { CodexDouble } from "./codex-double.ts";
import { OpenedTerminal } from "./opened-terminal.ts";
import { PowershellCommands } from "./powershell-commands.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

export class ChatDocks {
  public static readonly OTHER_CHAT: string = "Other work";

  public static pidOf(file: string): number {
    const pid = TeamRunApp.readPid(file);
    if (Object.isNull(pid))
      throw new Error(`${file} holds no process id.`);
    return pid;
  }

  public static writePidOf(file: string): string {
    return process.platform === "win32" ? PowershellCommands.write(file, "$PID") : `echo $$ > ${file}`;
  }

  public static dockTabsOf(page: Page): Locator {
    return page.getByRole("tablist").filter({ has: page.getByRole("tab", { name: "Activity" }) }).getByRole("tab");
  }

  public static terminalTabsOf(page: Page): Locator {
    return ChatDocks.dockTabsOf(page).filter({ hasNotText: /Activity|Edited files/ });
  }

  public static viewTabOf(page: Page, key: string): Locator {
    return page.locator(`nol-tab[data-tab-key='${key}']`);
  }

  public static dockOf(page: Page, side: string): Locator {
    return page.locator(`nol-dock[data-side='${side}']`);
  }

  public static async placeOfAsync(tab: Locator): Promise<ITabPlace> {
    return await tab.evaluate((element): ITabPlace => {
      const group = element.closest("nol-tab-group");
      return { side: group?.getAttribute("data-side") ?? null, tabs: [...group?.querySelectorAll("nol-tab") ?? []].map(t => t.getAttribute("data-tab-key")) };
    });
  }

  public static async shownChatOfAsync(page: Page): Promise<string> {
    return (await page.locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").innerText()).trim();
  }

  public static async sendCommandAsync(app: TeamRunApp, command: string, variables: Readonly<Record<string, string>> = {}): Promise<Page> {
    const page = await app.openChatAsync(variables);
    await app.sendAsync(`${CodexDouble.RUN_PREFIX}${command}`);

    for (const tool of ["terminal_open", "terminal_run"]) {
      await page.getByRole("button", { name: /^Allow/ }).first().click({ timeout: 60_000 });
      await expect.poll(() => existsSync(app.codexLog) && readFileSync(app.codexLog, "utf8").includes(`${tool}: `), TeamRunApp.pollOf(30_000)).toBe(true);
    }
    await expect(page.getByText(/^Worked for /).first()).toBeVisible({ timeout: 60_000 });
    return page;
  }

  public static async openTerminalAsync(app: TeamRunApp): Promise<OpenedTerminal> {
    const shellFile = app.pidFile("shell");
    const page = await ChatDocks.sendCommandAsync(app, ChatDocks.writePidOf(shellFile));
    await expect.poll(() => TeamRunApp.readPid(shellFile), TeamRunApp.pollOf(30_000)).not.toBeNull();
    const found = ChatDocks.terminalTabsOf(page).first();
    await expect(found).toBeVisible({ timeout: 30_000 });
    const name = await found.getAttribute("aria-label") ?? "";
    expect(name).not.toBe("");
    const shell = ChatDocks.pidOf(shellFile);
    expect(TeamRunApp.isRunning(shell)).toBe(true);
    return new OpenedTerminal(page, shell, page.getByRole("tab", { name, exact: true }));
  }

  public static createOtherChat(app: TeamRunApp): void {
    const folder = path.join(app.work, "other");
    mkdirSync(folder);
    const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
    expect(opened.startsWith("0 "), opened).toBe(true);
    const projectId = JsonReader.parse(opened.slice("0 ".length)).readString("id");
    app.run(["teamrun", "new-chat", projectId, "--title", ChatDocks.OTHER_CHAT, "--json"]);
  }

  public static async showChatAsync(page: Page, title: string): Promise<void> {
    await page.getByRole("tree").locator(".nol-teamrun-conversation-title", { hasText: title }).first().click({ timeout: 60_000 });
    await expect(page.getByRole("tab", { name: title, exact: true })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
  }

  public static async dragAsync(page: Page, tab: Locator, after: Locator): Promise<void> {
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
  }

  public static async collapseDockAsync(page: Page, side: string): Promise<void> {
    const dock = ChatDocks.dockOf(page, side);
    await expect(dock).not.toHaveClass(/\bnol-dock-collapsed\b/);
    await ChatDocks.toggleDockAsync(page, side);
    await expect(dock).toHaveClass(/\bnol-dock-collapsed\b/);
    await expect(dock.locator(".nol-dock-strip-view").first()).toBeVisible();
  }

  public static async expandDockAsync(page: Page, side: string): Promise<void> {
    const dock = ChatDocks.dockOf(page, side);
    await expect(dock).toHaveClass(/\bnol-dock-collapsed\b/);
    await ChatDocks.toggleDockAsync(page, side);
    await expect(dock).not.toHaveClass(/\bnol-dock-collapsed\b/);
  }

  public static async isCollapsedAsync(page: Page, side: string): Promise<boolean> {
    return await ChatDocks.dockOf(page, side).evaluate(t => t.classList.contains("nol-dock-collapsed")) &&
      await ChatDocks.dockOf(page, side).locator(".nol-dock-strip-view").count() > 0;
  }

  public static async quitAsync(app: TeamRunApp, pids: readonly number[], isWorking: boolean = false): Promise<void> {
    const runtime = app.runtimeProcesses();
    expect(runtime.map(t => t.name)).not.toEqual([]);
    const known = new Set(runtime.map(t => t.pid));
    const started = [...pids.map(t => TeamRunApp.processOf(t)).filter(t => !Object.isNull(t)).filter(t => !known.has(t.pid)), ...runtime];
    expect(isWorking ? await app.quitStoppingWorkAsync() : app.quit()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);
    try {
      await expect.poll(() => TeamRunApp.aliveOf(started).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
    }
    finally {
      TeamRunApp.stopAlive(started);
    }
    expect(app.unexpectedFailures).toEqual([]);
  }

  private static async toggleDockAsync(page: Page, side: string): Promise<void> {
    await page.keyboard.press("ControlOrMeta+Shift+KeyP");
    const search = page.getByRole("combobox", { name: /^Search / });
    await expect(search).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(`Show or hide the ${side.toLowerCase()} dock`);
    await expect(page.getByRole("option").first()).toHaveAttribute("data-item", `desktop.commands/desktop.toggle${side}Dock`);
    await page.keyboard.press("Enter");
    await expect(search).toBeHidden();
  }
}
