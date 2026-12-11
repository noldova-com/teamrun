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
    return new Watched(projectId, chatId);
  }
}

test("a folder's checkpoint watcher stops when its only chat is deleted or moves away, and the rest stop when TeamRun quits", async ({ app }) => {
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

  const left = app.runtimeProcessesRunning(WATCHER);
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  await expect.poll(() => TeamRunApp.aliveOf(left).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
});
