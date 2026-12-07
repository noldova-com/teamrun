/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { ElementBox } from "./fixtures/element-box.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const ACCOUNTS_PAGE: string = "Accounts and hosts";
const ADD_ACCOUNT: string = "Add an account";
const AZURE_DEVOPS: string = "Azure DevOps";
const AZURE_COLUMN: string = "Azure";
const HOSTS: readonly string[] = ["GitHub", "GitHub Enterprise", AZURE_DEVOPS];
const COLUMNS: readonly string[] = ["GitHub", "GitHub Enterprise", AZURE_COLUMN];
const AZURE_CARD: string = "nol-git-accounts [data-setting='git.account.git-azure-devops.account']";
const GITHUB_CARD: string = "nol-git-accounts [data-setting='git.account.git-github.account']";
const SIGN_IN_CARD: string = "Sign in";
const SIGN_IN: string = "Sign in to Azure DevOps";

test("Settings' Accounts and hosts page offers Azure DevOps beside GitHub, under Add an account, as a card in line with GitHub's, in What each host can do, and in a sign-in dialog of its own", async ({ app }) => {
  const page = await app.openChatAsync();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, ACCOUNTS_PAGE);

  const accounts = page.locator("nol-git-accounts section.accounts");
  await expect(accounts.getByRole("heading", { level: 2 })).toHaveText(ACCOUNTS_PAGE, { timeout: 30_000 });
  const azure = page.locator(AZURE_CARD);
  const gitHub = page.locator(GITHUB_CARD);
  await expect(azure.getByRole("button", { name: SIGN_IN_CARD, exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(gitHub.getByRole("button", { name: SIGN_IN_CARD, exact: true })).toBeVisible({ timeout: 30_000 });
  const [azureEdges, gitHubEdges] = await Promise.all([ElementBox.ofAsync(azure), ElementBox.ofAsync(gitHub)]);
  ElementBox.expectAt(azureEdges.left, gitHubEdges.left, "the Azure DevOps card's start against GitHub's");
  ElementBox.expectAt(azureEdges.right, gitHubEdges.right, "the Azure DevOps card's end against GitHub's");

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
