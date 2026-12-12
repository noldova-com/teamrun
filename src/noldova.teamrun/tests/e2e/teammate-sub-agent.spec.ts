/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, type Locator, type Page } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

class HandOffSteps {
  public static readonly CHAT: string = "Cleanup";
  public static readonly HELPER: string = "Sol";
  public static readonly CAPPED: string = "Capped at Default, below its own mode, Full Access.";
  private static readonly SEARCH_FIELD: string = "nol-window-row .nol-window-row-search";
  private static readonly SEARCH_PANE: string = ".cdk-overlay-container .nol-search-pane";

  public static async startChatAsync(app: TeamRunApp, page: Page): Promise<string> {
    const folder = path.join(app.work, "site");
    mkdirSync(folder);
    const opened = app.run(["teamrun", "open-folder", folder, "--json"]);
    const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
    expect(projectId, opened).toBeDefined();
    const created = app.run(["teamrun", "new-chat", String(projectId), "--title", HandOffSteps.CHAT, "--json"]);
    const chatId = /"id":"([0-9a-f-]{36})"/.exec(created)?.[1];
    expect(chatId, created).toBeDefined();
    await page.getByRole("treeitem", { name: new RegExp(HandOffSteps.CHAT) }).first().click({ timeout: 60_000 });
    await expect(HandOffSteps.panelOf(page).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    return String(chatId);
  }

  public static panelOf(page: Page): Locator {
    return page.getByRole("tabpanel", { name: HandOffSteps.CHAT, exact: true });
  }

  public static async addHelperAsync(app: TeamRunApp, page: Page, chatId: string): Promise<void> {
    const providers = app.run(["teamrun", "list-providers", "--json"]);
    const providerId = /"id":"([^"]+)"/.exec(providers)?.[1];
    expect(providerId, providers).toBeDefined();
    await app.sendAsync(`${CodexDouble.TEAMMATE_PREFIX}${HandOffSteps.HELPER} ${String(providerId)} ${chatId}`);
    await page.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true }).click({ timeout: 60_000 });
    await expect(HandOffSteps.panelOf(page).getByText(`${CodexDouble.TEAMMATE_PREFIX}${HandOffSteps.HELPER} added`, { exact: true }))
      .toBeVisible({ timeout: 60_000 });
  }

  public static async giveHelperFullAccessAsync(page: Page): Promise<void> {
    await page.locator(HandOffSteps.SEARCH_FIELD).click();
    await page.getByRole("combobox", { name: /^Search / }).fill(">Manage teammates");
    await expect(page.locator(HandOffSteps.SEARCH_PANE).getByRole("option").first()).toContainText("Manage teammates");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: `Edit ${HandOffSteps.HELPER}`, exact: true }).click({ timeout: 60_000 });
    const dialog = page.getByRole("dialog");
    await dialog.locator("nol-select.nol-teamrun-mode").getByRole("button").click({ timeout: 60_000 });
    await page.getByRole("listbox", { name: "Permission mode" }).getByRole("option", { name: /^Full Access/ }).click();
    await page.getByRole("button", { name: "Use Full Access", exact: true }).click({ timeout: 60_000 });
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await TeamRunApp.showTabAsync(page, HandOffSteps.CHAT);
  }
}

test("a teammate hands a brief to another teammate of the chat as a sub-agent in a mode capped below its own, whose approval says so, and a name the chat lacks is refused",
  async ({ app }) => {
    test.setTimeout(240_000);
    const page = await app.openChatAsync();
    const chatId = await HandOffSteps.startChatAsync(app, page);
    const panel = HandOffSteps.panelOf(page);
    await HandOffSteps.addHelperAsync(app, page, chatId);
    await HandOffSteps.giveHelperFullAccessAsync(page);

    await app.sendAsync(`${CodexDouble.SUB_AGENT_PREFIX}${HandOffSteps.HELPER} ${CodexDouble.ASK_PREFIX}rm -rf build`);
    const card = page.locator("nol-permission-card").filter({ hasText: `${HandOffSteps.HELPER}, a sub-agent working on ${CodexDouble.SUB_AGENT_DESCRIPTION}, asks.` });
    await expect(card).toContainText(HandOffSteps.CAPPED, { timeout: 60_000 });
    await card.getByRole("button", { name: "Allow", exact: true }).click();
    await expect(panel.getByText(new RegExp(`^${CodexDouble.SUB_AGENT_PREFIX}${CodexDouble.ASK_PREFIX}`))).toBeVisible({ timeout: 60_000 });
    const messages = app.run(["teamrun", "list-messages", chatId, "--json"]);
    expect([messages.includes(`"teammate":"${HandOffSteps.HELPER}"`), messages.includes("\"mode\":\"Default\""), messages.includes("\"cappedFrom\":\"Full Access\"")],
      messages).toEqual([true, true, true]);

    await app.sendAsync(`${CodexDouble.SUB_AGENT_PREFIX}Zed ${CodexDouble.REPLY_PREFIX}hi`);
    await expect(panel.getByText("No teammate of this chat is named \"Zed\"")).toBeVisible({ timeout: 60_000 });
    expect(app.unexpectedFailures).toEqual([]);
  });
