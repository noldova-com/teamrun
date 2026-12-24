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
  public static readonly WAITING: readonly string[] = ["Then add an elevation field the same way.", "Keep the README's feature list in step."];
}

test("the home, messages and permissions pages' shots: two answers, an @mention, a quoted answer, the Permissions menu and two waiting messages", async ({ app }) => {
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

  const answered = team.panel.getByText(Messages.REVIEWED, { exact: true });
  await answered.selectText();
  await expect(page.getByRole("button", { name: "Quote", exact: true })).toBeVisible();
  await DocsShot.takeAsync(page, "messages-quote", team.panel);
  const quoteRow = page.getByRole("menuitem", { name: "Quote in a new chat", exact: true });
  await DocsShot.takeAsync(page, "messages-quote-menu", team.panel, async () => {
    await page.keyboard.press("Escape");
    await expect(quoteRow).toHaveCount(0);
    await answered.click({ button: "right" });
    await expect(quoteRow).toBeVisible();
  });
  await page.keyboard.press("Escape");
  await expect(quoteRow).toHaveCount(0);
  await page.evaluate(() => getSelection()?.removeAllRanges());

  const composer = team.panel.getByRole("combobox", { name: "Message", exact: true });
  await composer.pressSequentially("@");
  const mentions = page.getByRole("listbox", { name: "Teammates" });
  await expect(mentions.getByRole("option", { name: new RegExp(DocsTeam.TESTER, "u") })).toBeVisible({ timeout: 60_000 });
  await page.mouse.move(0, 0);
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
  const answer = card.getByRole("button", { name: "Deny", exact: true });
  const first = `More actions for "${Messages.WAITING[0] ?? ""}"`;
  await waiting.getByRole("button", { name: first, exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Send now" })).toBeVisible();
  await expect(answer).toBeInViewport({ ratio: 1 });
  await DocsShot.takeFromAsync(page, "messages-waiting", team.panel, waiting);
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
