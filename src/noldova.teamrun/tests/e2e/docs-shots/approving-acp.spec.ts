/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { expect } from "playwright/test";

import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class ApprovingAcp {
  public static readonly DOUBLE: string = path.join(import.meta.dirname, "..", "fixtures", "acp-fork-double.ts");
  public static readonly NAME: string = "Trail agent";
}

test("the approving page's ACP shot: an added ACP agent's Run a command card with its folder, its variable, Run once and Don't run", async ({ app }) => {
  const pids = path.join(app.work, "fork.pid");
  const page = await app.startAsync({}, [], DocsScene.SCALE_SWITCHES);
  const providers = page.locator("nol-teamrun-providers-view");
  await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });

  await providers.getByRole("button", { name: "Add provider", exact: true }).click();
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Local ACP command", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(ApprovingAcp.NAME);
  await dialog.getByRole("textbox", { name: "Command", exact: true }).fill(process.execPath);
  await dialog.getByRole("textbox", { name: "Arguments", exact: true }).fill(`${ApprovingAcp.DOUBLE}\n${pids}\nnpm\nrun\ndev`);
  await dialog.getByRole("button", { name: "Add command", exact: true }).click();
  await expect(dialog.getByRole("list", { name: "Local ACP commands" })).toContainText(ApprovingAcp.NAME, { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  const save = providers.locator(".nol-teamrun-add-save");
  await expect(save).toBeEnabled({ timeout: 60_000 });
  await save.click();
  await providers.getByRole("button", { name: "Continue", exact: true }).click({ timeout: 60_000 });
  const teammate = providers.getByRole("form", { name: "Your first teammate" });
  const answeredBy = teammate.locator("nol-select.nol-teamrun-provider").getByRole("button");
  await answeredBy.click();
  await page.getByRole("listbox", { name: "Answered by" }).getByRole("option").filter({ hasText: ApprovingAcp.NAME }).click();
  await expect(answeredBy).toContainText(ApprovingAcp.NAME);
  await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
  await expect(teammate).toBeHidden();

  await app.sendAsync("Start the server");
  const ask = page.locator("nol-permission-card").filter({ hasText: "Variable: FORK_PIDS=" });
  await expect(ask).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "approving-terminal-card", ask);
  await ask.getByRole("button", { name: "Don't run", exact: true }).click();
  await expect(ask).toBeHidden({ timeout: 60_000 });
});
