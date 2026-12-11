/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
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
const FOLDER_ITEM: string = process.platform === "darwin" ? "Show in Finder"
  : process.platform === "win32" ? "Show in File Explorer" : "Open containing folder";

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

test("a reply's link to a file in the chat's folder shows as its chip with its card on hover, and its card opens under a reply that's only that link,"
  + " in light and dark, while a link out of the folder stays plain",
  async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const repository = GitRepository.create(app.work);
  repository.write("README.md", "# Hello\n");
  mkdirSync(path.join(repository.folder, "documents"));
  repository.write("documents/ARCHITECTURE.md", "# Architecture\n\nThe app has a main process, a runtime and a window.\nEach part talks over the protocol.\n");
  writeFileSync(path.join(app.work, "elsewhere.md"), "# Elsewhere\n");
  const opened = app.run(["teamrun", "open-folder", repository.folder, "--json"]);
  const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
  expect(projectId, opened).toBeDefined();
  app.run(["teamrun", "new-chat", String(projectId), "--title", "Hello world", "--json"]);
  const show = page.getByRole("button", { name: "Show the left dock", exact: true }).filter({ visible: true });
  if (await show.count() > 0)
    await show.first().click();
  await page.getByRole("treeitem", { name: /Hello world/ }).first().click({ timeout: 60_000 });
  for (const side of DOCKS) {
    const hide = page.getByRole("button", { name: `Hide the ${side} dock`, exact: true }).filter({ visible: true });
    if (await hide.count() > 0)
      await hide.first().click();
    await expect(hide).toHaveCount(0);
  }

  const cards = page.locator(".link-card nol-link-reference-card").filter({ visible: true });
  const chips = page.locator("a.nol-link-reference-chip").filter({ visible: true });
  const stops = page.getByRole("button", { name: "Stop", exact: true });
  await page.emulateMedia({ colorScheme: "light" });
  await app.sendAsync("reply: [ARCHITECTURE.md](documents/ARCHITECTURE.md)");
  await expect(cards.locator(".nol-link-reference-card-title")).toHaveText(["ARCHITECTURE.md"], { timeout: 30_000 });
  await expect(stops).toHaveCount(0, { timeout: 60_000 });
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await cards.last().scrollIntoViewIfNeeded();
    await testInfo.attach(`file-cards-open-${look}`, { body: await page.screenshot(), contentType: "image/png" });
  }
  const place = cards.last().locator(".nol-link-reference-card-location a");
  await expect(place).toHaveText("site/documents");
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await page.mouse.move(0, 0);
    await place.hover();
    await expect(place.locator(".nol-link-reference-card-place-part").first()).toHaveCSS("text-decoration-line", "underline");
    await expect(page.getByRole("tooltip").filter({ visible: true })).toHaveText(FOLDER_ITEM, { timeout: 10_000 });
    await testInfo.attach(`file-cards-folder-hover-${look}`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.mouse.move(0, 0);

  await page.emulateMedia({ colorScheme: "light" });
  await app.sendAsync("reply: The parts are in [the architecture notes](documents/ARCHITECTURE.md), and [the notes elsewhere](../elsewhere.md) stay out.");
  await expect(chips).toHaveCount(2, { timeout: 30_000 });
  await expect(stops).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("a.nol-markdown-file-link", { hasText: "the notes elsewhere" })).toHaveCount(1);
  await expect(cards).toHaveCount(1);
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await page.mouse.move(0, 0);
    await chips.last().hover();
    const hovered = page.locator("nol-link-reference-card:not(.nol-link-reference-card-in-message)").filter({ visible: true });
    await expect(hovered.locator(".nol-link-reference-card-title")).toHaveText("ARCHITECTURE.md", { timeout: 10_000 });
    await testInfo.attach(`file-cards-hover-${look}`, { body: await page.screenshot(), contentType: "image/png" });
  }
  const rows = page.locator("nol-menu").filter({ visible: true }).getByRole("menuitem");
  for (const look of LOOKS) {
    await page.emulateMedia({ colorScheme: look });
    await page.mouse.move(0, 0);
    await chips.last().click({ button: "right" });
    await expect(rows).toHaveText(["Open", FOLDER_ITEM], { timeout: 10_000 });
    await testInfo.attach(`file-cards-menu-${look}`, { body: await page.screenshot(), contentType: "image/png" });
    await page.keyboard.press("Escape");
    await expect(rows).toHaveCount(0);
  }
});
