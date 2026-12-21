/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

import { expect } from "playwright/test";

import { ChatDocks } from "./fixtures/chat-docks.ts";
import { RunningCommand } from "./fixtures/running-command.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

test("an agent's command runs in a terminal tied to its chat, shows in the panel and as a step, and quitting ends it", async ({ app }, testInfo) => {
  const shellFile = app.pidFile("shell");
  const programFile = app.pidFile("program");
  const command = RunningCommand.commandOf(shellFile, programFile, RunningCommand.beatFileOf(app));
  const page = await ChatDocks.sendCommandAsync(app, command);

  await page.locator(".activity-toggle").first().click();
  await expect(page.locator(".run-toggle").first()).toBeVisible({ timeout: 60_000 });
  for (const toggle of await page.locator(".run-toggle").all())
    await toggle.click();
  const step = page.getByRole("button", { name: /^Run in / }).first();
  await expect(step).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => TeamRunApp.readPid(programFile), TeamRunApp.pollOf(30_000)).not.toBeNull();
  await step.click();
  await expect(page.getByText(command, { exact: false }).first()).toBeVisible();
  await expect(page.getByText("e2e-ran").first()).toBeVisible();

  const activity = page.getByRole("tab", { name: "Activity" });
  const dockTabs = ChatDocks.dockTabsOf(page);
  await expect.soft(dockTabs).toHaveCount(3, { timeout: 30_000 });
  const tab = ChatDocks.terminalTabsOf(page).first();
  if (await tab.isVisible()) {
    await expect.soft(tab.locator(".nol-tab-label")).toHaveText(RunningCommand.shellNameIn(readFileSync(app.codexLog, "utf8")));
    expect(Math.abs(await RunningCommand.topOfAsync(tab) - await RunningCommand.topOfAsync(activity))).toBeLessThan(2);
  }
  expect(readFileSync(app.codexLog, "utf8")).toContain("transport: http");
  await testInfo.attach("chat-terminal", { body: await page.screenshot(), contentType: "image/png" });
  await app.snapshotAsync(testInfo, "before-quit");

  const shell = ChatDocks.pidOf(shellFile);
  const program = ChatDocks.pidOf(programFile);
  expect(TeamRunApp.isRunning(shell)).toBe(true);
  expect(TeamRunApp.isRunning(program)).toBe(true);
  await ChatDocks.quitAsync(app, [shell, program], true);
});

test("with TEAMRUN_MCP_ENDPOINT=off, which no longer turns it off, an agent reaches its terminal through the packaged endpoint, and quitting ends it", async ({ app }) => {
  const shellFile = app.pidFile("shell");
  const programFile = app.pidFile("program");
  await ChatDocks.sendCommandAsync(app, RunningCommand.commandOf(shellFile, programFile, RunningCommand.beatFileOf(app)), { TEAMRUN_MCP_ENDPOINT: "off" });
  await expect.poll(() => TeamRunApp.readPid(programFile), TeamRunApp.pollOf(30_000)).not.toBeNull();

  expect(readFileSync(app.codexLog, "utf8")).toContain("transport: http");
  const shell = ChatDocks.pidOf(shellFile);
  const program = ChatDocks.pidOf(programFile);
  expect([TeamRunApp.isRunning(shell), TeamRunApp.isRunning(program)]).toEqual([true, true]);
  await ChatDocks.quitAsync(app, [shell, program], true);
});

test("the person stops an agent's command with Ctrl+C in its terminal in the panel, and the terminal's shell keeps running", async ({ app }) => {
  const running = await RunningCommand.runAsync(app);

  await running.focusTerminalAsync();
  await running.stopProgramAsync();

  await running.expectShellAnswersAsync(app);
  await expect(running.tab).toBeVisible();
  await ChatDocks.quitAsync(app, [running.shell]);
});

test("the person closes an agent's terminal from the panel, and its tab goes and its shell and program end", async ({ app }) => {
  const running = await RunningCommand.runAsync(app);

  await RunningCommand.closeTabAsync(running.tab, running.name);

  await expect(running.tab).toBeHidden();
  await expect(ChatDocks.dockTabsOf(running.page)).toHaveCount(2);
  await expect(ChatDocks.terminalTabsOf(running.page)).toHaveCount(0);
  await expect.poll(() => [TeamRunApp.isRunning(running.shell), TeamRunApp.isRunning(running.program)], TeamRunApp.pollOf(30_000)).toEqual([false, false]);
  await ChatDocks.quitAsync(app, []);
});

test("closing a chat while its terminal runs a program hides the tab, and opening the chat again shows it with the program still running", async ({ app }) => {
  const running = await RunningCommand.runAsync(app);
  const title = await ChatDocks.shownChatOfAsync(running.page);
  const chat = running.page.getByRole("tab", { name: title, exact: true });
  await expect(chat).toBeVisible();

  await RunningCommand.closeTabAsync(chat, title);
  await expect(chat).toBeHidden();
  await expect(running.tab).toBeHidden();
  await RunningCommand.expectBeatingAsync(running.beat);

  await running.page.getByRole("tree").locator(".nol-teamrun-conversation-title", { hasText: title }).first().click();
  await expect(chat).toBeVisible({ timeout: 30_000 });
  await expect(running.tab).toBeVisible({ timeout: 30_000 });
  await RunningCommand.expectBeatingAsync(running.beat);
  await running.focusTerminalAsync();
  await running.stopProgramAsync();
  await running.expectShellAnswersAsync(app);
  await ChatDocks.quitAsync(app, [running.shell]);
});
