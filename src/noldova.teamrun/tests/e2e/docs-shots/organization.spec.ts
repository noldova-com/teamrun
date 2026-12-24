/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsStatusBar } from "../fixtures/docs-status-bar.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

test("the organization pages' shots: the tree, the Explorer, the canvas controls, Cards show, a card's details, a team message, one teammate and editing",
  async ({ app }) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
    await DocsTeam.seedAsync(app, page, scene);

    const explorer = page.getByRole("tree", { name: "Organizations", exact: true });
    const row = explorer.getByRole("treeitem", { name: DocsTeam.ORGANIZATION, exact: true });
    await row.click({ button: "right", timeout: 60_000 });
    await page.getByRole("menuitem", { name: "Open organization", exact: true }).click();
    const view = page.locator("nol-teamrun-organization-view");
    await expect(view.getByRole("group", { name: DocsTeam.TESTER, exact: true })).toBeVisible({ timeout: 60_000 });
    if (await row.getAttribute("aria-expanded") === "false")
      await row.locator(".nol-teamrun-twistie").click();
    await expect(explorer.getByRole("treeitem", { name: "App", exact: true })).toBeVisible();
    await DocsShot.takeAsync(page, "organization-explorer", explorer);
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await view.locator(".nol-canvas-fit").click();
    await DocsShot.takeAsync(page, "organization-canvas-controls", view.locator(".nol-canvas-tools"));

    await view.getByRole("button", { name: "Cards show" }).click();
    const fields = page.getByRole("menu").filter({ hasText: "Every card shows" });
    await expect(fields).toBeVisible();
    await DocsShot.takeAsync(page, "organization-cards-show", fields);
    await page.keyboard.press("Escape");
    await expect(fields).toBeHidden();

    const details = page.locator("nol-teamrun-organization-details");
    const shown = details.locator(".details").filter({ hasText: DocsTeam.BUILDER });
    await page.mouse.move(0, 0);
    const builder = view.getByRole("group", { name: DocsTeam.BUILDER, exact: true }).first();
    await builder.focus();
    await builder.press("Space");
    await expect(shown).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "organization-details", shown);
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden({ timeout: 60_000 });

    const messages = view.getByRole("complementary", { name: "Messages", exact: true });
    await view.getByRole("button", { name: "Message App", exact: true }).click();
    await expect(messages.getByRole("list", { name: "Recipients", exact: true }).getByRole("listitem")).toHaveCount(2, { timeout: 60_000 });
    await messages.getByRole("combobox", { name: "Message", exact: true }).fill("Please add a distance field to each trail note, with its tests.");
    await DocsShot.takeAsync(page, "organization-message", messages);

    await view.getByRole("button", { name: `Message ${DocsTeam.REVIEWER}`, exact: true }).click();
    await expect(messages.getByRole("heading", { name: DocsTeam.REVIEWER })).toBeVisible({ timeout: 60_000 });
    await expect(messages.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await DocsStatusBar.wholeAsync(page);
    await DocsShot.takeAsync(page, "organization-tree");
    await DocsShot.takeAsync(page, "organization-one-teammate", messages);

    await view.getByRole("button", { name: "Edit structure", exact: true }).click();
    await view.getByRole("button", { name: "Edit App", exact: true }).click();
    const editor = view.locator("nol-teamrun-organization-unit-editor");
    await expect(editor.getByRole("textbox").first()).toHaveValue("App", { timeout: 60_000 });
    await DocsShot.takeAsync(page, "organization-edit", view);
    await DocsShot.takeAsync(page, "organization-unit-editor", editor);
    await view.getByRole("button", { name: "Done editing", exact: true }).click();
    await expect(editor).toBeHidden();
    expect(app.unexpectedFailures).toEqual([]);
  });
