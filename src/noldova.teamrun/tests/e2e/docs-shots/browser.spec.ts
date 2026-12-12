/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

test("the browser page's shots: a chat with its Browser page and the reply's Browser step, and a page's toolbar", async ({ app }) => {
  const scene = new DocsScene();
  const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  const team = await DocsTeam.seedAsync(app, page, scene);

  await app.submitAsync(`${CodexDouble.BROWSER_PREFIX}browser_snapshot`);
  await expect(page.getByRole("tab", { name: "New tab", exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsTeam.openAsync(page, DocsTeam.CHAT);
  await expect(team.panel.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, { timeout: 60_000 });
  await expect(team.panel.getByRole("combobox", { name: "Message", exact: true })).toHaveValue("");
  await DocsShot.takeAsync(page, "browser-chat-page");

  writeFileSync(path.join(team.folder, "options.html"), "<!doctype html><title>Options</title><h1>Trail options</h1>");
  await app.submitAsync(`${CodexDouble.PAGE_PREFIX}options.html`);
  await expect(page.getByRole("tab", { name: CodexDouble.PAGE_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
  const toolbar = page.locator("nol-teamrun-page-document .nol-teamrun-page-toolbar");
  await expect(toolbar.locator(".nol-teamrun-page-name")).toHaveText(CodexDouble.PAGE_TITLE, { timeout: 60_000 });
  await DocsShot.takeAsync(page, "browser-page-tab", toolbar);
  expect(app.unexpectedFailures).toEqual([]);
});
