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
import { DocsWindow } from "../fixtures/docs-window.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Window {
  public static readonly SERVER: string = "trail-docs";
  public static readonly SECOND_ACCOUNT: string = "Work";
  public static readonly SETTING: RegExp = /^Lets a coding agent running outside TeamRun/u;
}

test("the window, MCP servers, outside sessions and ACP agents pages' shots: the whole window, a shared server, outside sessions on and the ACP agents dialog",
  async ({ app }) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SHOT_SWITCHES);
    await expect(ChatDocks.dockOf(page, "Bottom")).toHaveClass(/\bnol-dock-collapsed\b/u, { timeout: 60_000 });
    await DocsStatusBar.wholeAsync(page);
    await page.locator("nol-status-bar").getByRole("button", { name: /5h \d+%/u }).click();
    const accounts = page.locator("nol-teamrun-providers-view");
    await accounts.getByRole("button", { name: "Add provider", exact: true }).click();
    const added = accounts.locator("nol-teamrun-provider-add");
    await added.locator(".nol-teamrun-kind-card[data-kind='codex']").click();
    await added.getByRole("textbox", { name: "Name" }).fill(Window.SECOND_ACCOUNT);
    await added.locator(".nol-teamrun-add-save").click();
    await expect(added).toBeHidden({ timeout: 60_000 });
    await expect(accounts.locator(".nol-teamrun-your-providers").getByText(DocsScene.ACCOUNT)).toHaveCount(2, { timeout: 60_000 });
    await page.getByRole("tab", { name: /^New chat/u }).click();
    await expect(accounts).toBeHidden();
    await DocsStatusBar.namedAsync(page);
    await page.mouse.move(0, 0);
    await DocsShot.takeAsync(page, "window-tour");

    await DocsTeam.runCommandAsync(page, "Manage MCP servers");
    const servers = page.locator("nol-teamrun-mcp-servers-view");
    await servers.getByRole("button", { name: "Add server", exact: true }).click({ timeout: 60_000 });
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(Window.SERVER);
    await dialog.getByRole("textbox", { name: "Command", exact: true }).fill("npx");
    await dialog.getByRole("textbox", { name: "Arguments", exact: true }).fill("-y\ntrail-docs-mcp");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    await servers.locator(".nol-teamrun-shared-mcp-row").filter({ hasText: Window.SERVER }).click();
    await expect(servers.getByRole("region", { name: Window.SERVER, exact: true })).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "mcp-servers-page", servers);

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search settings", exact: true }).fill("teamrun.outsideSessions");
    await page.getByRole("checkbox", { name: Window.SETTING }).click();
    await expect(page.getByRole("checkbox", { name: Window.SETTING })).toBeChecked();
    await page.getByRole("searchbox", { name: "Search settings", exact: true }).fill("teamrun.connectOutsideAgents");
    await page.getByRole("button", { name: "Connect outside agents", exact: true }).click();
    const connection = page.locator("nol-teamrun-outside-connection-view");
    await expect(connection.locator(".nol-teamrun-show-token")).toBeVisible({ timeout: 60_000 });
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    const hidden = await connection.evaluate(t => t.scrollHeight - t.clientHeight);
    await DocsWindow.sizeAsync(app, DocsWindow.HEIGHT + hidden);
    if (!Object.isNull(DocsShot.folder))
      await expect.poll(() => connection.evaluate(t => t.scrollHeight - t.clientHeight), { message: "the whole connection view in sight" }).toBe(0);
    await DocsShot.takeAsync(page, "outside-sessions-page", connection);
    await DocsWindow.sizeAsync(app, DocsWindow.HEIGHT);
    await ChatDocks.expandDockAsync(page, "Left");
    await ChatDocks.expandDockAsync(page, "Right");

    await TeamRunApp.showTabAsync(page, "Providers");
    const providers = page.locator("nol-teamrun-providers-view");
    await providers.getByRole("button", { name: "Add provider", exact: true }).click();
    await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
    const agents = page.getByRole("dialog");
    await expect(agents.locator(".nol-teamrun-acp-agent").first()).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "acp-agents-dialog", agents);
    await page.keyboard.press("Escape");
    await expect(agents).toBeHidden();
    expect(app.unexpectedFailures).toEqual([]);
  });
