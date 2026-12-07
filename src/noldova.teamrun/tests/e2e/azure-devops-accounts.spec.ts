/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, type Page, expect } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

interface IEdges {
  readonly left: number;
  readonly right: number;
}

const ACCOUNTS_PAGE: string = "Accounts and hosts";
const PAGES: string = "Settings pages";
const ADD_ACCOUNT: string = "Add an account";
const AZURE_DEVOPS: string = "Azure DevOps";
const AZURE_COLUMN: string = "Azure";
const HOSTS: readonly string[] = ["GitHub", "GitHub Enterprise", AZURE_DEVOPS];
const COLUMNS: readonly string[] = ["GitHub", "GitHub Enterprise", AZURE_COLUMN];
const AZURE_CARD: string = "nol-git-accounts [data-setting='git.account.git-azure-devops.account']";
const GITHUB_CARD: string = "nol-git-accounts [data-setting='git.account.git-github.account']";
const SIGN_IN_CARD: string = "Sign in";
const SIGN_IN: string = "Sign in to Azure DevOps";
const TOLERANCE_REM: number = 0.05;

const edgesOf = (locator: Locator): Promise<IEdges> => locator.evaluate(t => {
  const box = t.getBoundingClientRect();
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return { left: box.left / rem, right: box.right / rem };
});

const expectAt = (actual: number, expected: number, what: string): void => {
  expect(Math.abs(actual - expected), `${what}: ${actual} rem against ${expected} rem`).toBeLessThan(TOLERANCE_REM);
};

const choosePageAsync = async (page: Page, title: string): Promise<void> => {
  const settings = page.locator("nol-settings");
  const select = settings.locator(".nol-settings-page-select").getByRole("button");
  const item = settings.locator(".nol-settings-pages").getByRole("treeitem", { name: title, exact: true, includeHidden: true });
  await expect.poll(async () => await select.isVisible() || await item.isVisible(), TeamRunApp.pollOf(30_000)).toBe(true);
  if (await select.isVisible()) {
    await select.click();
    await page.getByRole("listbox", { name: PAGES }).getByRole("option", { name: title, exact: true }).click();
  } else
    await item.click({ timeout: 30_000 });
  await expect(item).toHaveAttribute("aria-selected", "true");
};

test("Settings' Accounts and hosts page offers Azure DevOps beside GitHub, under Add an account, as a card in line with GitHub's, in What each host can do, and in a sign-in dialog of its own", async ({ app }) => {
  const page = await app.openChatAsync();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await choosePageAsync(page, ACCOUNTS_PAGE);

  const accounts = page.locator("nol-git-accounts section.accounts");
  await expect(accounts.getByRole("heading", { level: 2 })).toHaveText(ACCOUNTS_PAGE, { timeout: 30_000 });
  const azure = page.locator(AZURE_CARD);
  const gitHub = page.locator(GITHUB_CARD);
  await expect(azure.getByRole("button", { name: SIGN_IN_CARD, exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(gitHub.getByRole("button", { name: SIGN_IN_CARD, exact: true })).toBeVisible({ timeout: 30_000 });
  const [azureEdges, gitHubEdges] = await Promise.all([edgesOf(azure), edgesOf(gitHub)]);
  expectAt(azureEdges.left, gitHubEdges.left, "the Azure DevOps card's start against GitHub's");
  expectAt(azureEdges.right, gitHubEdges.right, "the Azure DevOps card's end against GitHub's");

  const columns = page.locator("nol-git-accounts section.features").getByRole("columnheader");
  await expect.poll(async () => [...await columns.allTextContents()].map(t => t.trim()).filter(t => t !== "").sort(), TeamRunApp.pollOf(30_000))
    .toEqual([...COLUMNS].sort());

  await accounts.getByRole("button", { name: ADD_ACCOUNT, exact: true }).click();
  const items = page.getByRole("menu").getByRole("menuitem");
  await expect.poll(async () => [...await items.allTextContents()].map(t => t.trim()).sort(), TeamRunApp.pollOf(30_000)).toEqual([...HOSTS].sort());
  await items.filter({ hasText: AZURE_DEVOPS }).click();
  await expect(page.getByRole("dialog", { name: SIGN_IN })).toBeVisible({ timeout: 30_000 });
  expect(app.unexpectedFailures).toEqual([]);
});
