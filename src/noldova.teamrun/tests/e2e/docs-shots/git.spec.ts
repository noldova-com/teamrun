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

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Git {
  public static readonly DOUBLE: string = path.join(import.meta.dirname, "..", "fixtures", "github-double.ts");
  public static readonly CODE: string = "E2ED-0002";
  public static readonly ACCOUNT: string = "nol-git-accounts [data-setting='git.account.git-github.account']";
  public static readonly PULL: string = "https://github.com/octocat/hello-world/pull/42";
  public static readonly ASK: string = "Open a pull request for the greeting fix.";
}

test("the git page's shot: a reply's pull request chip with its card open", async ({ app }) => {
  const log = path.join(app.work, "github.log");
  const scene = new DocsScene().reply(Git.ASK, `I opened [the greeting fix](${Git.PULL}) for review.`);
  const variables = { ...scene.variablesIn(app.work), TEAMRUN_GITHUB_DOUBLE_CODE: Git.CODE, TEAMRUN_GITHUB_DOUBLE_LOG: log };
  const page = await app.openChatAsync(variables, [Git.DOUBLE], DocsScene.SCALE_SWITCHES);
  await app.electronApp.evaluate(({ shell }) => {
    shell.openExternal = (): Promise<void> => Promise.resolve();
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "Accounts and hosts");
  await page.locator(Git.ACCOUNT).getByRole("button", { name: "Sign in", exact: true }).click({ timeout: 30_000 });
  const section = page.getByRole("dialog", { name: "Sign in to GitHub" }).locator(".nol-git-github-setting");
  await section.getByRole("button", { name: "Sign in to GitHub", exact: true }).click({ timeout: 30_000 });
  await expect(section.locator(".nol-git-github-code")).toHaveText(Git.CODE, { timeout: 30_000 });
  writeFileSync(`${log}.approved`, "");
  await expect(section.getByRole("heading", { name: "Octo E2E", exact: true })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();

  await app.sendAsync(Git.ASK);
  await ChatDocks.collapseDockAsync(page, "Left");
  await ChatDocks.collapseDockAsync(page, "Right");
  const chip = page.locator("a.nol-link-reference-chip").filter({ visible: true }).last();
  await expect(chip).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, { timeout: 60_000 });
  const card = page.locator("nol-link-reference-card:not(.nol-link-reference-card-in-message)").filter({ visible: true });
  const showCardAsync = async (): Promise<void> => {
    await page.mouse.move(0, 0);
    await chip.hover();
    await expect(card.locator(".nol-link-reference-card-title")).toHaveText("Fix the greeting", { timeout: 10_000 });
  };
  await DocsShot.takeAsync(page, "git-chip", null, showCardAsync);
  expect(app.unexpectedFailures).toEqual([]);
});
