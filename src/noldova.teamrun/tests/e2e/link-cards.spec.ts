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

import { GitRepository } from "./fixtures/git-repository.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const DOUBLE: string = path.join(import.meta.dirname, "fixtures", "github-double.ts");
const USER_CODE: string = "E2ED-0002";
const NAME: string = "Octo E2E";
const GITHUB_CARD: string = "nol-git-accounts [data-setting='git.account.git-github.account']";
const PULL: string = "https://github.com/octocat/hello-world/pull/42";
const ISSUE: string = "https://github.com/octocat/hello-world/issues/7";
const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
const DOCKS: readonly string[] = ["left", "right"];

test("a message that's only a link to a pull request or an issue shows its card under it, in light and dark, in a chat with no folder and in one with one,"
  + " with the side docks hidden",
  async ({ app }, testInfo) => {
  const log = path.join(app.work, "github.log");
  const page = await app.openChatAsync({ TEAMRUN_GITHUB_DOUBLE_CODE: USER_CODE, TEAMRUN_GITHUB_DOUBLE_LOG: log }, [DOUBLE]);
  await app.electronApp.evaluate(({ shell }) => {
    shell.openExternal = (): Promise<void> => Promise.resolve();
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "Accounts and hosts");
  await page.locator(GITHUB_CARD).getByRole("button", { name: "Sign in", exact: true }).click({ timeout: 30_000 });
  const section = page.getByRole("dialog", { name: "Sign in to GitHub" }).locator(".nol-git-github-setting");
  await section.getByRole("button", { name: "Sign in to GitHub", exact: true }).click({ timeout: 30_000 });
  await expect(section.locator(".nol-git-github-code")).toHaveText(USER_CODE, { timeout: 30_000 });
  writeFileSync(`${log}.approved`, "");
  await expect(section.getByRole("heading", { name: NAME, exact: true })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();

  const cards = page.locator(".link-card nol-link-reference-card").filter({ visible: true });
  const stops = page.getByRole("button", { name: "Stop", exact: true });
  for (const chat of ["no-folder", "folder"]) {
    if (chat === "folder") {
      const repository = GitRepository.create(app.work);
      repository.write("README.md", "# Hello\n");
      const opened = app.run(["teamrun", "open-folder", repository.folder, "--json"]);
      const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
      expect(projectId, opened).toBeDefined();
      app.run(["teamrun", "new-chat", String(projectId), "--title", "Hello world", "--json"]);
      await page.getByRole("button", { name: "Show the left dock", exact: true }).filter({ visible: true }).first().click();
      await page.getByRole("treeitem", { name: /Hello world/ }).first().click({ timeout: 60_000 });
      await expect(cards).toHaveCount(0, { timeout: 30_000 });
    }
    for (const side of DOCKS) {
      const hide = page.getByRole("button", { name: `Hide the ${side} dock`, exact: true }).filter({ visible: true });
      if (await hide.count() > 0)
        await hide.first().click();
      await expect(hide).toHaveCount(0);
    }
    for (const [link, item, titles] of [[PULL, "pull", ["Fix the greeting"]], [ISSUE, "issue", ["Fix the greeting", "Add a README"]]] as const) {
      await page.emulateMedia({ colorScheme: "light" });
      await app.sendAsync(link);
      await expect(cards.locator(".nol-link-reference-card-title")).toHaveText(titles, { timeout: 30_000 });
      await expect(stops).toHaveCount(0, { timeout: 60_000 });
      for (const look of LOOKS) {
        await page.emulateMedia({ colorScheme: look });
        await cards.last().scrollIntoViewIfNeeded();
        await testInfo.attach(`link-cards-${chat}-${item}-${look}`, { body: await page.screenshot(), contentType: "image/png" });
      }
    }
  }
});
