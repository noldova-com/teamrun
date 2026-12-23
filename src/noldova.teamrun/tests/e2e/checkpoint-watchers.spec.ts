/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type Page } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const WATCHER: string = "fsmonitor--daemon";
const ID: RegExp = /"id":"([0-9a-f-]{36})"/;

class Watched {
  public readonly projectId: string;
  public readonly chatId: string;

  public constructor(projectId: string, chatId: string) {
    this.projectId = projectId;
    this.chatId = chatId;
  }

  public static async openAsync(app: TeamRunApp, page: Page, name: string, watchers: number): Promise<Watched> {
    const folder = path.join(app.work, name.toLowerCase());
    mkdirSync(folder);
    writeFileSync(path.join(folder, "README.md"), `# ${name}\n`);
    const projectId = ID.exec(app.run(["teamrun", "open-folder", folder, "--json"]))?.[1] ?? "";
    const chatId = ID.exec(app.run(["teamrun", "new-chat", projectId, "--title", name, "--json"]))?.[1] ?? "";
    await page.getByRole("treeitem", { name: new RegExp(name) }).first().click({ timeout: 60_000 });
    await expect(page.getByRole("tabpanel", { name, exact: true }).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await app.submitAsync(`Say hello in ${name}`);
    await expect.poll(() => app.runtimeProcessesRunning(WATCHER).length, TeamRunApp.pollOf(60_000)).toBe(watchers);
    await Watched.replyEndedAsync(page, name);
    return new Watched(projectId, chatId);
  }

  public static async attachAsync(app: TeamRunApp, page: Page, name: string, watchers: number): Promise<void> {
    const folder = path.join(app.work, name.toLowerCase());
    mkdirSync(folder);
    writeFileSync(path.join(folder, "README.md"), `# ${name}\n`);
    expect(ID.exec(app.run(["teamrun", "new-chat", "--title", name, "--json"]))?.[1]).toBeTruthy();
    await app.electronApp.evaluate(({ dialog }, chosen) => {
      Object.assign(dialog, { showOpenDialog: () => Promise.resolve({ canceled: false, filePaths: [chosen] }) });
    }, folder);
    await Watched.chooseAsync(page, name, "Attach a folder…");
    await expect(page.getByRole("tabpanel", { name, exact: true }).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await app.submitAsync(`Say hello in ${name}`);
    await expect.poll(() => app.runtimeProcessesRunning(WATCHER).length, TeamRunApp.pollOf(60_000)).toBe(watchers);
    await Watched.replyEndedAsync(page, name);
  }

  private static async replyEndedAsync(page: Page, name: string): Promise<void> {
    const reply = page.getByRole("tabpanel", { name, exact: true }).getByRole("article", { name: /^Codex, / });
    await expect(reply.getByRole("button", { name: "Show stats", exact: true, includeHidden: true })).toBeAttached({ timeout: 60_000 });
  }

  public static async chooseAsync(page: Page, name: string, item: string): Promise<void> {
    const row = page.getByRole("treeitem", { name: new RegExp(name) }).first();
    await row.click({ timeout: 60_000 });
    await row.hover();
    await row.locator(".nol-teamrun-row-actions").first().click({ timeout: 60_000 });
    await page.getByRole("menuitem", { name: item, exact: true }).click({ timeout: 60_000 });
  }
}

test("a folder's checkpoint watcher stops when its only chat is deleted, moves away or detaches it, and the rest stop at quit", async ({ app }) => {
  test.skip(process.platform === "linux", "Git's fsmonitor daemon, which a checkpoint watch runs, runs on macOS and Windows only");
  test.setTimeout(300_000);
  const page = await app.openChatAsync();
  const alpha = await Watched.openAsync(app, page, "Alpha", 1);
  const beta = await Watched.openAsync(app, page, "Beta", 2);
  const gamma = await Watched.openAsync(app, page, "Gamma", 3);

  expect(app.run(["teamrun", "delete-chat", alpha.chatId, "--json"])).toMatch(/^0 /);
  await expect.poll(() => app.runtimeProcessesRunning(WATCHER).length, TeamRunApp.pollOf(30_000)).toBe(2);
  expect(app.run(["teamrun", "move-chat", beta.chatId, gamma.projectId, "--json"])).toMatch(/^0 /);
  await expect.poll(() => app.runtimeProcessesRunning(WATCHER).length, TeamRunApp.pollOf(30_000)).toBe(1);
  await Watched.attachAsync(app, page, "Delta", 2);
  await Watched.chooseAsync(page, "Delta", "Detach the folder");
  await page.getByRole("dialog", { name: "Detach the folder from this chat?" }).getByRole("button", { name: "Detach", exact: true }).click({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /^Works in the attached folder / })).toBeHidden({ timeout: 60_000 });
  await expect.poll(() => app.runtimeProcessesRunning(WATCHER).length, TeamRunApp.pollOf(30_000)).toBe(1);

  const left = app.runtimeProcessesRunning(WATCHER);
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  await expect.poll(() => TeamRunApp.aliveOf(left).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
});
