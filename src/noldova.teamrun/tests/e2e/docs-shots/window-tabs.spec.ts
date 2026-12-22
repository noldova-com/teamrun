/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import path from "node:path";

import { type Locator, type Page, expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsTool } from "../fixtures/docs-tool.ts";
import { type TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Tabs {
  public static readonly WORKING: string = "Photo import";
  public static readonly WAITING: string = "Offline maps";
  public static readonly NOTED: string = "Release notes";
  public static readonly ASKED: string = "Draft the release notes.";
  public static readonly NOTE: RegExp = /For you, no rush$/u;
  public static readonly WAITS: RegExp = /waiting for your answer$/u;

  public static of(page: Page, title: string): Locator {
    return page.locator(".nol-tab-group-strip nol-tab").filter({ hasText: title });
  }

  public static async openAsync(app: TeamRunApp, page: Page, projectId: string, title: string): Promise<Locator> {
    app.run(["teamrun", "new-chat", projectId, "--title", title, "--json"]);
    const panel = await DocsTeam.openAsync(page, title);
    await page.getByRole("treeitem", { name: new RegExp(title, "u") }).first().dblclick();
    return panel;
  }
}

test("the window page's shot of three chats' tabs, one working, one waiting and one with something for the person, whose note waiting comes before, stays while a reply runs and is there again after a restart",
  async ({ app }) => {
    const scene = new DocsScene().tools(Tabs.ASKED, [new DocsTool("teamrun_flag_for_person", { line: "Which version should the notes name?" })], "The notes are drafted.");
    const variables = scene.variablesIn(app.work);
    const page = await app.openChatAsync(variables, [], DocsScene.SCALE_SWITCHES);
    const folder = path.join(app.work, "trail-notes");
    mkdirSync(folder, { recursive: true });
    const projectId = app.openFolder(folder);
    await Tabs.openAsync(app, page, projectId, Tabs.WORKING);
    await app.sendAsync("hold: I import the photos.");
    await Tabs.openAsync(app, page, projectId, Tabs.WAITING);
    await app.sendAsync("ask: npm test");
    const panel = await Tabs.openAsync(app, page, projectId, Tabs.NOTED);
    await app.sendAsync(Tabs.ASKED);
    await expect(panel.getByText("The notes are drafted.", { exact: true })).toBeVisible({ timeout: 120_000 });

    const noted = Tabs.of(page, Tabs.NOTED);
    await expect(noted).toHaveAttribute("aria-label", Tabs.NOTE, { timeout: 60_000 });
    await expect(noted).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await expect(Tabs.of(page, Tabs.WORKING)).toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await expect(Tabs.of(page, Tabs.WAITING)).toHaveAttribute("aria-label", Tabs.WAITS, { timeout: 60_000 });
    await DocsShot.takeAsync(page, "window-tabs", page.locator(".nol-tab-group-strip").filter({ has: page.locator("nol-tab").filter({ hasText: Tabs.NOTED }) }));

    await app.sendAsync("ask: npm run build");
    await expect(noted).toHaveAttribute("aria-label", Tabs.WAITS, { timeout: 60_000 });
    await panel.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true }).click();
    await expect(noted).toHaveAttribute("aria-label", Tabs.NOTE, { timeout: 60_000 });
    await app.sendAsync("hold: I add the pictures.");
    await expect(noted).toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await expect(noted).toHaveAttribute("aria-label", Tabs.NOTE);

    await ChatDocks.quitAsync(app, [], true);
    const restarted = Tabs.of(await app.startAsync(variables, [], DocsScene.SCALE_SWITCHES), Tabs.NOTED);
    await expect(restarted).toHaveAttribute("aria-label", Tabs.NOTE, { timeout: 60_000 });
    await expect(restarted).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    expect(app.unexpectedFailures).toEqual([]);
  });
