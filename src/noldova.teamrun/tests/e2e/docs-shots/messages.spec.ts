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
import { test } from "../fixtures/teamrun-app.fixture.ts";

class Messages {
  public static readonly BUILD: string = "Add a distance field to each trail note.";
  public static readonly BUILT: string = "Each trail note now has a distance in kilometres, shown under its title.";
  public static readonly REVIEW: string = "Review the distance field change.";
  public static readonly REVIEWED: string = "The change reads well. One point: round the distance to one decimal before showing it.";
  public static readonly TESTS: string = "Run the tests before the review.";
  public static readonly WHEEL_STEP: number = 40;
  public static readonly WAITING: readonly string[] = ["Then add an elevation field the same way.", "Keep the README's feature list in step."];
}

test("the home, messages and permissions pages' shots: two answers, an @mention, the Permissions menu and two waiting messages", async ({ app }) => {
  const scene = new DocsScene().reply(Messages.BUILD, Messages.BUILT).reply(Messages.REVIEW, Messages.REVIEWED)
    .command(Messages.TESTS, "npm test", "The tests pass.");
  const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  const team = await DocsTeam.seedAsync(app, page, scene);
  scene.variablesIn(app.work);

  await app.sendAsync(`@${DocsTeam.BUILDER} ${Messages.BUILD}`);
  await expect(team.panel.getByText(Messages.BUILT, { exact: true })).toBeVisible({ timeout: 60_000 });
  await app.sendAsync(`@${DocsTeam.REVIEWER} ${Messages.REVIEW}`);
  await expect(team.panel.getByText(Messages.REVIEWED, { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.mouse.move(0, 0);
  await expect(page.locator(".cdk-overlay-container nol-tooltip")).toHaveCount(0);
  await DocsShot.takeAsync(page, "home-window");

  const composer = team.panel.getByRole("combobox", { name: "Message", exact: true });
  await composer.pressSequentially("@");
  const mentions = page.getByRole("listbox", { name: "Teammates" });
  await expect(mentions.getByRole("option", { name: new RegExp(DocsTeam.TESTER, "u") })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "messages-composer", team.panel);
  await page.keyboard.press("Escape");
  await composer.fill("");

  await team.panel.getByRole("button", { name: /^Permissions in this chat: / }).click();
  const permissions = page.getByRole("menu", { name: "Permissions in this chat", exact: true });
  await expect(permissions.getByText("Plan first", { exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "permissions-menu", permissions);
  await page.keyboard.press("Escape");
  await expect(permissions).toBeHidden();

  await app.sendAsync(`@${DocsTeam.BUILDER} ${Messages.TESTS}`);
  const card = page.locator("nol-permission-card");
  await expect(card).toBeVisible({ timeout: 60_000 });
  for (const line of Messages.WAITING) {
    await composer.fill(line);
    await composer.press("Alt+Enter");
    await expect(composer).toHaveValue("");
  }
  const waiting = team.panel.getByRole("region", { name: "Waiting messages", exact: true });
  await expect(waiting.getByText(Messages.WAITING[1] ?? "", { exact: true })).toBeVisible({ timeout: 60_000 });
  const asked = team.panel.locator("nol-teamrun-history-message").filter({ hasText: Messages.TESTS });
  if (Object.isNull(DocsShot.folder)) {
    await team.panel.getByRole("feed", { name: "Messages", exact: true }).hover();
    await expect(async () => {
      await page.mouse.wheel(0, -Messages.WHEEL_STEP);
      await expect(asked).toBeInViewport({ ratio: 1, timeout: 500 });
    }).toPass({ timeout: 10_000 });
  }
  const first = `More actions for "${Messages.WAITING[0] ?? ""}"`;
  await waiting.getByRole("button", { name: first, exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Send now" })).toBeVisible();
  await expect(asked).toBeInViewport({ ratio: 1 });
  await DocsShot.takeFromAsync(page, "messages-waiting", team.panel, asked);
  await page.keyboard.press("Escape");
  for (const line of Messages.WAITING) {
    await waiting.getByRole("button", { name: `More actions for "${line}"`, exact: true }).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
  }
  await expect(waiting).toBeHidden({ timeout: 60_000 });
  await card.getByRole("button", { name: "Deny" }).click();
  await expect(card).toBeHidden({ timeout: 60_000 });
  expect(app.unexpectedFailures).toEqual([]);
});
