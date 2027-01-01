/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const DAILY: string = "teamrun-daily-";
const NOTE: string = "Some of this step's saved data is missing.";
const LINES: readonly string[] = Array.from({ length: 60 }, (_, index) => `Line ${String(index + 1)} of the reply being read.`);
const READ: string = LINES.at(-11) ?? "";
const COMMANDS: readonly string[] = ["npm run first", "npm run last"];
const READ_TOP: number = 100;
const FOLLOWED: number = 120;

test("a chat that is open during the repair shows what came back, and the line being read stays where it was", async ({ app }) => {
  test.setTimeout(600_000);
  const module = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  const backups = path.join(app.dataFolder, "backups");
  const listDaily = (): readonly string[] => readdirSync(backups).filter(t => t.startsWith(DAILY));
  const readCount = (query: string): number => {
    const database = new DatabaseSync(module, { timeout: 5_000 });
    try {
      return Number(database.prepare(query).get()?.["count"]);
    }
    finally {
      database.close();
    }
  };
  const countContents = (): number => readCount("SELECT count(*) AS count FROM messageContents");

  const scene = new DocsScene();
  for (const command of COMMANDS)
    scene.reply(command, "Done.", [{ id: command, type: "commandExecution", command, cwd: app.work, status: "completed", exitCode: 0,
      aggregatedOutput: `A made-up line of ${command}.\n`.repeat(200) }]);
  const variables = scene.variablesIn(app.work);
  const first = await app.openChatAsync(variables);
  for (const [index, asked] of [COMMANDS[0] ?? "", CodexDouble.REPLY_PREFIX + LINES.join("\n\n"), COMMANDS[1] ?? ""].entries()) {
    await app.sendAsync(asked);
    await expect.poll(() => readCount("SELECT count(*) AS count FROM messages WHERE status = 'Completed'"), TeamRunApp.pollOf(120_000)).toBe(2 * (index + 1));
  }
  await expect.poll(countContents, TeamRunApp.pollOf(120_000)).toBeGreaterThanOrEqual(COMMANDS.length);
  await first.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(first, "TeamRun");
  const wasOn = first.locator("[data-setting='teamrun.dailyBackup']").getByRole("checkbox");
  await wasOn.click();
  await expect(wasOn).not.toBeChecked();
  const opened = first.getByRole("tab", { name: "Settings", exact: true });
  await opened.hover();
  await opened.getByRole("button", { name: "Close Settings", exact: true }).click();
  await expect(opened).toHaveCount(0);
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);

  for (const name of listDaily())
    rmSync(path.join(backups, name));
  const kept = countContents();
  const stamp = new Date(Date.now() - 86_400_000).toISOString().replace(/[-:]|\.\d+/gu, "");
  const database = new DatabaseSync(module, { timeout: 5_000 });
  try {
    database.exec(`UPDATE messages SET json = json_set(json, '$.details', json_array(json_object('sequence', 0, 'kind', 'Text',
      'text', 'Question ' || sequence, 'payload', NULL, 'createdAt', createdAt))) WHERE json ->> '$.author' = 'User'`);
    database.prepare("VACUUM INTO ?").run(path.join(backups, `${DAILY}1-${stamp}.sqlite`));
    database.exec("DELETE FROM messageContents; DELETE FROM messageLights");
  }
  finally {
    database.close();
  }

  const page = await app.startAsync(variables);
  const list = page.locator("nol-teamrun-history .nol-virtual-list-viewport").first();
  const row = page.locator(".nol-teamrun-conversation-row").first();
  await expect(row).toBeVisible({ timeout: 120_000 });
  if (!await list.isVisible())
    await row.click();
  await expect(list.getByText(READ, { exact: true })).toBeVisible({ timeout: 60_000 });
  await list.getByRole("button", { name: /^Worked for/u }).last().click();
  await expect(list.getByText(NOTE)).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("tab", { name: "Settings", exact: true });
  await settings.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Split", exact: true }).click();
  await page.getByRole("menuitem", { name: "Split right", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "TeamRun");
  const daily = page.locator("[data-setting='teamrun.dailyBackup']").getByRole("checkbox");
  await daily.scrollIntoViewIfNeeded();
  await expect(daily).not.toBeChecked();

  const read = list.getByText(READ, { exact: true });
  const topOf = async (): Promise<number> => await read.evaluate(t => Math.round(t.getBoundingClientRect().top));
  const left = await read.evaluate((line, top) => {
    const view = line.closest(".nol-virtual-list-viewport");
    if (!view)
      return 0;
    view.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
    view.scrollTop += line.getBoundingClientRect().top - view.getBoundingClientRect().top - top;
    return view.scrollHeight - view.clientHeight - view.scrollTop;
  }, READ_TOP);
  expect(left).toBeGreaterThan(FOLLOWED);
  await expect(read).toBeInViewport();
  await expect(list.getByText(NOTE)).toHaveCount(1);
  let top = Number.NaN;
  await expect.poll(async () => {
    const previous = top;
    top = await topOf();
    return top === previous;
  }, TeamRunApp.pollOf(30_000)).toBe(true);
  await page.evaluate(([text, start]) => {
    const { dataset } = document.body;
    dataset["moved"] = "0";
    dataset["gone"] = "0";
    const watch = (): void => {
      const line = [...document.querySelectorAll("nol-teamrun-history p")].find(t => t.textContent === text);
      if (line)
        dataset["moved"] = String(Math.max(Number(dataset["moved"]), Math.abs(line.getBoundingClientRect().top - Number(start))));
      else
        dataset["gone"] = String(Number(dataset["gone"]) + 1);
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }, [READ, String(top)]);
  expect(listDaily()).toHaveLength(1);

  await daily.click();

  await expect(list.getByText(NOTE)).toHaveCount(0, { timeout: 180_000 });
  await expect(list.getByRole("button", { name: "Ran a command", exact: true }).last()).toBeVisible();
  expect(countContents()).toBe(kept);
  await expect(read).toBeInViewport();
  expect(await page.evaluate(() => ({ ...document.body.dataset }))).toMatchObject({ gone: "0", moved: expect.stringMatching(/^[01](?:\.\d+)?$/u) });
  await list.evaluate(view => {
    view.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
    view.scrollTop = 0;
  });
  await expect(list.getByText(LINES[0] ?? "", { exact: true })).toBeInViewport({ timeout: 60_000 });
  await expect(list.getByText(NOTE)).toHaveCount(0);
  expect(app.unexpectedFailures).toEqual([]);
});
