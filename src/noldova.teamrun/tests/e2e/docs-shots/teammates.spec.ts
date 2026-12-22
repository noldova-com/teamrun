/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { expect } from "playwright/test";

import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { type TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Teammates {
  public static readonly WIDTH: number = 1280;
  public static readonly HEIGHT: number = 800;
  public static readonly TALL: number = 1000;

  public static async sizeAsync(app: TeamRunApp, height: number): Promise<void> {
    if (Object.isNull(DocsShot.folder))
      return;
    await app.electronApp.evaluate(({ BrowserWindow }, wanted) => {
      for (const shown of BrowserWindow.getAllWindows())
        shown.setContentSize(wanted.width, wanted.height);
    }, { width: Teammates.WIDTH, height });
    await expect.poll(() => app.page.evaluate(() => innerHeight),
      { message: `the window ${height}px tall, which needs a screen at least twice that, as README's docs shots command gives`, timeout: 30_000 })
      .toBe(height);
  }
}

test("the teammates page's shots: the Teammates tab, Edit teammate for Reviewer, its Model list, a custom context window, a chat's own mode and a chat's members bar", async ({ app }) => {
  const scene = new DocsScene();
  const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  const team = await DocsTeam.seedAsync(app, page, scene);
  const members = team.panel.getByRole("group", { name: "Chat members", exact: true });
  await expect(members.getByRole("button", { name: DocsTeam.REVIEWER, exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "teammates-members-bar", members);

  await DocsTeam.runCommandAsync(page, "Manage teammates");
  const teammates = page.locator("nol-teamrun-teammates-view");
  await expect(teammates.getByText(DocsTeam.TESTER, { exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "teammates-tab", teammates);

  await Teammates.sizeAsync(app, Teammates.TALL);
  await teammates.getByRole("button", { name: `Edit ${DocsTeam.REVIEWER}`, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(DocsTeam.REVIEWER);
  const heading = dialog.getByText("Teammate", { exact: true });
  if (Object.isNull(DocsShot.folder))
    await heading.scrollIntoViewIfNeeded();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await DocsShot.takeAsync(page, "teammates-dialog", dialog);
  await dialog.locator("nol-select.nol-teamrun-model").getByRole("button").click();
  const models = page.getByRole("listbox", { name: "Model", exact: true });
  await expect(models.getByRole("option", { name: "GPT-5.5-Codex", exact: true })).toBeVisible();
  await DocsShot.takeAsync(page, "teammates-model", models);
  await models.getByRole("option", { selected: true }).click();
  await expect(models).toBeHidden();
  await dialog.locator("nol-select.nol-teamrun-context-window").getByRole("button").click();
  await page.getByRole("listbox", { name: "Context window" }).getByRole("option", { name: "Custom" }).click();
  const contextWindow = dialog.locator(".nol-teamrun-field").filter({ has: page.locator("nol-select.nol-teamrun-context-window") });
  await contextWindow.getByRole("textbox").fill("400K");
  await expect(contextWindow).toContainText("Type a size of 64K or more, with K or M after it.");
  await DocsShot.takeAsync(page, "messages-context-window", contextWindow);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await DocsTeam.openAsync(page, DocsTeam.CHAT);
  const composer = team.panel.getByRole("combobox", { name: "Message", exact: true });
  await composer.fill(`@${DocsTeam.REVIEWER} Look over the last change.`);
  await team.panel.getByRole("button", { name: /^Permissions in this chat: / }).click();
  await page.getByRole("menu", { name: "Permissions in this chat", exact: true }).getByText("Read Only", { exact: true }).click();
  await expect(team.panel.getByRole("button", { name: /^Permissions in this chat: .*Read Only/u })).toBeVisible();
  await composer.fill("");
  await DocsTeam.runCommandAsync(page, "Manage teammates");
  await teammates.getByRole("button", { name: `Edit ${DocsTeam.REVIEWER}`, exact: true }).click();
  const mode = dialog.locator(".nol-teamrun-field").filter({ has: page.locator("nol-select.nol-teamrun-mode") });
  await expect(mode).toContainText(`The chat “${DocsTeam.CHAT}” keeps its own choice: Read Only.`);
  await mode.scrollIntoViewIfNeeded();
  await DocsShot.takeAsync(page, "teammates-chat-choice", mode);
  await dialog.locator("nol-select.nol-teamrun-model").getByRole("button").click();
  await models.getByRole("option", { name: "GPT-5.5-Mini", exact: true }).click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await Teammates.sizeAsync(app, Teammates.HEIGHT);

  await DocsTeam.openAsync(page, DocsTeam.CHAT);
  await composer.fill(`@${DocsTeam.REVIEWER} Look over the last change.`);
  const picker = team.panel.locator(".nol-teamrun-composer-picker").filter({ visible: true });
  await expect(picker).toContainText("GPT-5.5-Mini");
  await picker.click();
  const menu = page.getByRole("menu").filter({ hasText: "GPT-5.5-Mini" });
  const rows = menu.locator(".nol-teamrun-composer-models button[nol-menu-item]");
  await expect(rows).toHaveCount(3);
  await expect(rows.last()).toHaveAttribute("aria-checked", "true");
  await DocsShot.takeAsync(page, "messages-teammate-model", menu);
  await page.keyboard.press("Escape");
  await composer.fill("");
  expect(app.unexpectedFailures).toEqual([]);
});
