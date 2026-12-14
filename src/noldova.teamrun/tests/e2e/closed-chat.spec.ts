/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { RunningCommand } from "./fixtures/running-command.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const ANSWER: string = "An answer to let go of";
const MODEL_LIST: string = "request model/list";
const TITLE: string = "Long history";

declare global {
  var closedHistories: WeakRef<Element>[];
}

test("closing a chat's tab lets go of its history while its composer still waits for a model list", async ({ app }) => {
  const scene = path.join(app.work, "scene.json");
  writeFileSync(scene, JSON.stringify({ unanswered: [] }));
  const page = await app.openChatAsync({ [CodexDouble.SCENE_VARIABLE]: scene });
  const folder = path.join(app.work, "site");
  mkdirSync(folder);
  const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
  const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
  expect(projectId, opened).toBeDefined();
  app.run(["teamrun", "new-chat", String(projectId), "--title", TITLE, "--json"]);
  await page.getByRole("treeitem", { name: TITLE }).first().click({ timeout: 60_000 });
  const panel = page.getByRole("tabpanel", { name: TITLE, exact: true });
  await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}${ANSWER}`);
  await expect(panel.getByText(ANSWER, { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeVisible({ timeout: 60_000 });
  const tracked = await panel.locator("nol-teamrun-history").filter({ visible: true }).evaluateAll(t => {
    globalThis.closedHistories = t.map(u => new WeakRef(u));
    return t.length;
  });
  expect(tracked).toBe(1);

  const asked = (): number => readFileSync(app.codexLog, "utf8").split(MODEL_LIST).length - 1;
  const before = asked();
  await panel.locator(".nol-teamrun-composer-picker").filter({ visible: true }).click();
  writeFileSync(scene, JSON.stringify({ unanswered: ["model/list"] }));
  await page.locator(".nol-teamrun-refresh-models").click();
  await expect.poll(asked, TeamRunApp.pollOf(10_000)).toBeGreaterThan(before);
  await page.keyboard.press("Escape");
  await RunningCommand.closeTabAsync(TeamRunApp.tabOf(page, TITLE), TITLE);
  await expect(TeamRunApp.tabOf(page, TITLE)).toHaveCount(0);
  await page.locator(".nol-teamrun-composer-picker").filter({ visible: true }).click();
  await expect(page.locator(".nol-teamrun-refresh-models")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".nol-teamrun-refresh-models")).toHaveCount(0);

  const countKeptAsync = async (): Promise<number> => {
    await page.requestGC();
    return page.evaluate(() => globalThis.closedHistories.filter(t => !Object.isUndefined(t.deref())).length);
  };
  await expect.poll(countKeptAsync, { message: "the closed chat's histories still in memory", ...TeamRunApp.pollOf(5_000) }).toBe(0);
  expect(app.unexpectedFailures).toEqual([]);
});
