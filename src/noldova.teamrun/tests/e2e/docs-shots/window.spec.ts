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
  public static readonly SETTING: RegExp = /^Lets a coding agent running outside TeamRun/u;
}

test("the window, MCP servers, outside sessions and ACP agents pages' shots: the whole window, a shared server, outside sessions on and the ACP agents dialog",
  async ({ app }) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
    await expect(ChatDocks.dockOf(page, "Bottom")).toHaveClass(/\bnol-dock-collapsed\b/u, { timeout: 60_000 });
    await DocsStatusBar.wholeAsync(page);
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
    await expect.poll(() => connection.evaluate(t => t.scrollHeight - t.clientHeight), { message: "the whole connection view in sight" })
      .toBe(Object.isNull(DocsShot.folder) ? hidden : 0);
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
