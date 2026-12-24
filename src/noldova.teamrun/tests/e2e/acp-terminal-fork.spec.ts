/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { PointerPlace } from "./fixtures/pointer-place.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";
import type { StartedProcess } from "./fixtures/started-process.ts";

const DOUBLE: string = path.join(import.meta.dirname, "fixtures", "acp-fork-double.ts");
const NAME: string = "Fork double";
const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];

const hasEnded = (started: StartedProcess | null | undefined): boolean => Object.isNullOrUndefined(started) || !TeamRunApp.isAlive(started);

for (const ending of ["TeamRun quits", "its own row is stopped"]) test("a command of an added ACP agent, run once from its card, is finished once its first process"
  + ` exited, and the child it left holding its output runs on in a row of its own until ${ending}`, async ({ app }, testInfo) => {
  test.skip(process.platform !== "linux", "Linux, where the fixture reads processes from /proc and the leftovers are found by the command's process group");
  const pids = path.join(app.work, "fork.pid");
  const page = await app.startAsync();
  const providers = page.locator("nol-teamrun-providers-view");
  await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });

  await providers.getByRole("button", { name: "Add provider", exact: true }).click();
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Local ACP command", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(NAME);
  await dialog.getByRole("textbox", { name: "Command", exact: true }).fill(process.execPath);
  await dialog.getByRole("textbox", { name: "Arguments", exact: true }).fill(`${DOUBLE}\n${pids}`);
  await dialog.getByRole("button", { name: "Add command", exact: true }).click();
  await expect(dialog.getByRole("list", { name: "Local ACP commands" })).toContainText(NAME, { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  const card = providers.getByRole("group", { name: "Provider type" }).getByRole("button").filter({ hasText: NAME });
  await expect(card).toHaveAttribute("aria-pressed", "true");
  const save = providers.locator(".nol-teamrun-add-save");
  await expect(save).toBeEnabled({ timeout: 60_000 });
  await save.click();
  await TeamRunApp.continueAsync(providers);
  const teammate = providers.getByRole("form", { name: "Your first teammate" });
  const answeredBy = teammate.locator("nol-select.nol-teamrun-provider").getByRole("button");
  await answeredBy.click();
  await page.getByRole("listbox", { name: "Answered by" }).getByRole("option").filter({ hasText: NAME }).click();
  await expect(answeredBy).toContainText(NAME);
  await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
  await expect(teammate).toBeHidden();

  await app.sendAsync("Start the server");
  const ask = page.locator("nol-permission-card").filter({ hasText: "Variable: FORK_PIDS=" });
  await expect(ask).toBeVisible({ timeout: 60_000 });
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await testInfo.attach(`approving-terminal-card-${look}`, { body: await PointerPlace.shotAsync(ask), contentType: "image/png" });
  }
  await page.emulateMedia({ colorScheme: "light" });
  await ask.getByRole("button", { name: "Run once", exact: true }).click();
  await expect.poll(() => TeamRunApp.readPid(pids), TeamRunApp.pollOf(60_000)).not.toBeNull();
  const [child, root] = readFileSync(pids, "utf8").trim().split(" ").map(t => TeamRunApp.processOf(Number(t)));

  await page.getByRole("tab", { name: "Background tasks", exact: true }).click();
  const tasks = page.locator("nol-teamrun-background-tasks-view");
  await expect(tasks).toBeVisible();
  const finished = tasks.locator(".tasks-group").filter({ has: page.getByRole("button", { name: /^Finished/u }) });
  const running = tasks.locator(".tasks-group").filter({ hasNot: page.getByRole("button", { name: /^Finished/u }) });
  await expect(running.locator("[data-nol-teamrun-task]")).toHaveCount(1, { timeout: 30_000 });
  await expect(running.locator(".nol-tool-call-cancel")).toHaveCount(1);
  await expect(finished).toHaveCount(0);
  expect(hasEnded(root), "the command's first process runs while its task does").toBe(false);

  writeFileSync(`${pids}.finish`, "");
  await expect.poll(() => hasEnded(root), TeamRunApp.pollOf(30_000)).toBe(true);
  await finished.getByRole("button", { name: "Finished 1", exact: true }).click({ timeout: 30_000 });
  await expect(finished.locator("[data-nol-teamrun-task]")).toHaveCount(1);
  await expect(running.locator("[data-nol-teamrun-task]")).toHaveCount(1, { timeout: 30_000 });
  await expect(tasks.locator(".nol-tool-call-cancel")).toHaveCount(1);
  expect(hasEnded(child), "the forked child runs on after its command is finished").toBe(false);

  if (ending !== "TeamRun quits") {
    await running.locator(".nol-tool-call-cancel").click();
    await expect.poll(() => hasEnded(child), TeamRunApp.pollOf(30_000)).toBe(true);
    await expect(running).toHaveCount(0);
    await expect(finished.locator("[data-nol-teamrun-task]")).toHaveCount(2);
  }

  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  await expect.poll(() => hasEnded(child), TeamRunApp.pollOf(30_000)).toBe(true);
});
