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

class ApprovingFailedAgain {
  public static readonly DOUBLE: string = path.join(import.meta.dirname, "..", "fixtures", "acp-failing-double.ts");
  public static readonly NAME: string = "Failing double";
}

test("the approving page's failed-again shot: a reply that failed again in its session, with Start a new session", async ({ app }) => {
  const page = await app.startAsync({}, [], DocsScene.SCALE_SWITCHES);
  const providers = page.locator("nol-teamrun-providers-view");
  await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });

  await providers.getByRole("button", { name: "Add provider", exact: true }).click();
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Local ACP command", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(ApprovingFailedAgain.NAME);
  await dialog.getByRole("textbox", { name: "Command", exact: true }).fill(process.execPath);
  await dialog.getByRole("textbox", { name: "Arguments", exact: true }).fill(ApprovingFailedAgain.DOUBLE);
  await dialog.getByRole("button", { name: "Add command", exact: true }).click();
  await expect(dialog.getByRole("list", { name: "Local ACP commands" })).toContainText(ApprovingFailedAgain.NAME, { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  const save = providers.locator(".nol-teamrun-add-save");
  await expect(save).toBeEnabled({ timeout: 60_000 });
  await save.click();
  await providers.getByRole("button", { name: "Continue", exact: true }).click({ timeout: 60_000 });
  const teammate = providers.getByRole("form", { name: "Your first teammate" });
  const answeredBy = teammate.locator("nol-select.nol-teamrun-provider").getByRole("button");
  await answeredBy.click();
  await page.getByRole("listbox", { name: "Answered by" }).getByRole("option").filter({ hasText: ApprovingFailedAgain.NAME }).click();
  await expect(answeredBy).toContainText(ApprovingFailedAgain.NAME);
  await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
  await expect(teammate).toBeHidden();

  const errors = page.locator(".reply-error");
  await app.sendAsync("Summarize the notes");
  await expect(errors).toHaveCount(1, { timeout: 60_000 });
  await expect(errors.first()).toContainText("The provider's turn failed: Internal error (code -32603): API error (status 500)");
  await expect(errors.first().getByRole("button", { name: "Start a new session", exact: true })).toHaveCount(0);

  await app.sendAsync("Summarize the notes again");
  await expect(errors).toHaveCount(2, { timeout: 60_000 });
  const again = errors.nth(1);
  await expect(again).toContainText("failed again in the session its last reply failed in");
  const start = again.getByRole("button", { name: "Start a new session", exact: true });
  await expect(start).toBeVisible();
  await DocsShot.takeAsync(page, "approving-failed-again", again);
  expect(app.unexpectedFailures).toEqual([]);
});
