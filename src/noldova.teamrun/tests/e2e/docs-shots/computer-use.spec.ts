/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, type Page, expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsTool } from "../fixtures/docs-tool.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class ComputerUse {
  public static readonly ASK: string = "Add today's distances in Calculator and write the total in TextEdit.";
  public static readonly DONE: string = "I can use TextEdit and Calculator now.";
  public static readonly REASON: string = "Add up today's trail distances and write the total in a note.";
  public static readonly TEXT_EDIT: string = "com.apple.textedit";
  public static readonly CALCULATOR: string = "com.apple.calculator";
  public static readonly APPS: readonly string[] = [ComputerUse.TEXT_EDIT, ComputerUse.CALCULATOR];
  public static readonly SETTING: RegExp = /^Lets agents see the screen and use the pointer and keyboard/u;
  public static readonly ALLOW: string = "Allow in this chat";
  public static readonly SCREEN: string = "see and control the screen";

  public static async turnOnAsync(page: Page): Promise<void> {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search settings", exact: true }).fill("computer-use.enabled");
    const setting = page.getByRole("checkbox", { name: ComputerUse.SETTING });
    await setting.click({ timeout: 30_000 });
    await expect(setting).toBeChecked();
    await page.keyboard.press("Escape");
  }

  public static async allowAsync(card: Locator): Promise<void> {
    await expect(card).toBeVisible({ timeout: 60_000 });
    const isConfirmed = await card.getByText("High risk", { exact: true }).count() > 0;
    await card.getByRole("button", { name: ComputerUse.ALLOW, exact: true }).click();
    if (isConfirmed)
      await card.getByRole("toolbar", { name: "Confirm allow" }).getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(card).toBeHidden({ timeout: 60_000 });
  }
}

test("the computer use page's shots: a teammate's card asking to control TextEdit, and the Computer use page with what the chat may control",
  async ({ app }) => {
    test.skip(process.platform !== "darwin", "The computer use shots are taken on macOS");
    const request = new DocsTool("computer_request_apps", { apps: ComputerUse.APPS, reason: ComputerUse.REASON });
    const scene = new DocsScene().tools(ComputerUse.ASK, [request], ComputerUse.DONE);
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
    const team = await DocsTeam.seedAsync(app, page, scene);
    await ComputerUse.turnOnAsync(page);
    await DocsTeam.openAsync(page, DocsTeam.CHAT);

    await app.sendAsync(`@${DocsTeam.BUILDER} ${ComputerUse.ASK}`);
    const cards = page.locator("nol-permission-card");
    await ComputerUse.allowAsync(cards.filter({ hasText: ComputerUse.SCREEN }));
    const apps = cards.filter({ hasNotText: ComputerUse.SCREEN });
    for (let index = 0; index < ComputerUse.APPS.length; index++) {
      await expect(apps.first()).toBeVisible({ timeout: 60_000 });
      const card = page.locator(`nol-permission-card[data-nol-teamrun-approval='${await apps.first().getAttribute("data-nol-teamrun-approval")}']`);
      if ((await card.innerText()).includes(ComputerUse.TEXT_EDIT))
        await DocsShot.takeAsync(page, "computer-use-card", card);
      await ComputerUse.allowAsync(card);
    }
    await expect(team.panel.getByText(ComputerUse.DONE, { exact: true })).toBeVisible({ timeout: 60_000 });

    await DocsTeam.runCommandAsync(page, "Manage computer use");
    await ChatDocks.collapseDockAsync(page, "Left");
    const grants = page.locator("nol-teamrun-computer-use-grants-view nol-configuration-table");
    await expect(grants.getByRole("button", { name: /^Revoke/u })).toHaveCount(3, { timeout: 60_000 });
    await DocsShot.takeAsync(page, "computer-use-page", grants);
    expect(app.unexpectedFailures).toEqual([]);
  });
