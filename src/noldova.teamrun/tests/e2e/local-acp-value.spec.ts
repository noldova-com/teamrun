/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { expect } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const DOUBLE: string = path.join(import.meta.dirname, "fixtures", "acp-fork-double.ts");
const NAME: string = "Fork double";

test("a local ACP command with a saved value answers, and again after TeamRun is restarted", async ({ app }) => {
  const page = await app.startAsync();
  const providers = page.locator("nol-teamrun-providers-view");
  await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });
  await providers.getByRole("button", { name: "Add provider", exact: true }).click();
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Local ACP command", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(NAME);
  await dialog.getByRole("textbox", { name: "Command", exact: true }).fill(process.execPath);
  await dialog.getByRole("textbox", { name: "Arguments", exact: true }).fill(`${DOUBLE}\n${path.join(app.work, "fork.pid")}`);
  await dialog.locator(".nol-teamrun-acp-variable-add").click();
  await dialog.locator(".nol-teamrun-acp-variable-name").fill("SAMPLE_VALUE");
  await dialog.locator(".nol-teamrun-acp-variable-value").fill("sample");
  await dialog.getByRole("button", { name: "Add command", exact: true }).click();
  await expect(dialog.getByRole("list", { name: "Local ACP commands" })).toContainText(NAME, { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await providers.locator(".nol-teamrun-add-save").click({ timeout: 60_000 });
  await TeamRunApp.continueAsync(providers);
  const teammate = providers.getByRole("form", { name: "Your first teammate" });
  await teammate.locator("nol-select.nol-teamrun-provider").getByRole("button").click();
  await page.getByRole("listbox", { name: "Answered by" }).getByRole("option").filter({ hasText: NAME }).click();
  await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
  await expect(teammate).toBeHidden();

  const askAsync = async (text: string): Promise<void> => {
    await app.sendAsync(text);
    await expect(app.page.locator("nol-permission-card").filter({ hasText: "Variable: FORK_PIDS=" })).toBeVisible({ timeout: 60_000 });
  };
  const quitAsync = async (): Promise<void> => {
    expect(await app.quitStoppingWorkAsync()).toContain("\"outcome\":\"Quit\"");
    expect(await app.waitForExitAsync()).toBe(0);
  };
  await askAsync("Start the server");
  await quitAsync();

  await app.startAsync();
  await expect(app.composer).toBeEditable({ timeout: 60_000 });
  await askAsync("Start the server again");
  await expect(app.page.getByText("can't list its models")).toHaveCount(0);
  await quitAsync();
});
