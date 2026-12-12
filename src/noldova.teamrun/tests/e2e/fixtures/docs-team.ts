/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type Locator, type Page } from "playwright/test";

import type { DocsScene } from "./docs-scene.ts";
import { DocsTool } from "./docs-tool.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class DocsTeam {
  public static readonly CHAT: string = "Trail notes";
  public static readonly ORGANIZATION: string = "Trail Notes";
  public static readonly BUILDER: string = "Builder";
  public static readonly REVIEWER: string = "Reviewer";
  public static readonly TESTER: string = "Tester";
  private static readonly SETUP_CHAT: string = "Team setup";
  private static readonly SETUP: string = "Set up the Trail Notes team: Builder leads the App team with Tester, and Reviewer is the Review team.";
  private static readonly SET_UP: string = "The Trail Notes team is set up.";
  private static readonly ID: RegExp = /"id":"([0-9a-f-]{36})"/u;

  public readonly chatId: string;
  public readonly folder: string;
  public readonly panel: Locator;

  private constructor(chatId: string, folder: string, panel: Locator) {
    this.chatId = chatId;
    this.folder = folder;
    this.panel = panel;
  }

  public static async seedAsync(app: TeamRunApp, page: Page, scene: DocsScene): Promise<DocsTeam> {
    const folder = path.join(app.work, "trail-notes");
    mkdirSync(path.join(folder, "src"), { recursive: true });
    writeFileSync(path.join(folder, "README.md"), "# Trail Notes\n\nA small web app for keeping hiking notes.\n");
    const projectId = DocsTeam.idOf(app.run(["teamrun", "open-folder", folder, "--json"]));
    const chatId = DocsTeam.idOf(app.run(["teamrun", "new-chat", projectId, "--title", DocsTeam.CHAT, "--json"]));
    const setupId = DocsTeam.idOf(app.run(["teamrun", "new-chat", projectId, "--title", DocsTeam.SETUP_CHAT, "--json"]));
    const providerId = DocsTeam.idOf(app.run(["teamrun", "list-providers", "--json"]));
    scene.tools(DocsTeam.SETUP, DocsTeam.toolsOf(providerId, chatId), DocsTeam.SET_UP).variablesIn(app.work);
    const setup = await DocsTeam.openAsync(page, DocsTeam.SETUP_CHAT);
    await app.sendAsync(DocsTeam.SETUP);
    const allow = setup.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true });
    const done = setup.getByText(DocsTeam.SET_UP, { exact: true });
    await expect.poll(async () => {
      if (await allow.first().isVisible())
        await allow.first().click();
      return done.isVisible();
    }, { timeout: 120_000 }).toBe(true);
    app.run(["teamrun", "delete-chat", setupId]);
    return new DocsTeam(chatId, folder, await DocsTeam.openAsync(page, DocsTeam.CHAT));
  }

  public static async openAsync(page: Page, title: string): Promise<Locator> {
    await page.getByRole("treeitem", { name: new RegExp(title, "u") }).first().click({ timeout: 60_000 });
    const panel = page.getByRole("tabpanel", { name: title, exact: true });
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    return panel;
  }

  private static toolsOf(providerId: string, chatId: string): readonly DocsTool[] {
    return [
      DocsTeam.teammate(DocsTeam.BUILDER, "Builds the app's features and fixes its bugs.", providerId, "builder"),
      DocsTeam.teammate(DocsTeam.REVIEWER, "Reviews each change before it merges and says what to fix.", providerId, "reviewer"),
      DocsTeam.teammate(DocsTeam.TESTER, "Tests the app and reports what fails, with the steps to see it.", providerId, "tester"),
      new DocsTool("teamrun_create_organization", { name: DocsTeam.ORGANIZATION }, "organization"),
      new DocsTool("teamrun_create_unit_type", { organization_id: "{{organization.id}}", name: "Team" }, "team"),
      new DocsTool("teamrun_create_unit", { organization_id: "{{organization.id}}", name: "App", type_id: "{{team.id}}", lead_id: "{{builder.id}}" }, "app"),
      new DocsTool("teamrun_create_unit", { organization_id: "{{organization.id}}", name: "Review", type_id: "{{team.id}}" }, "review"),
      new DocsTool("teamrun_place_teammate", { organization_id: "{{organization.id}}", teammate_id: "{{tester.id}}", under_unit_id: "{{app.id}}" }),
      new DocsTool("teamrun_place_teammate", { organization_id: "{{organization.id}}", teammate_id: "{{reviewer.id}}", under_unit_id: "{{review.id}}" }),
      new DocsTool("teamrun_add_teammate_to_chat", { chat_id: chatId, teammate_id: "{{builder.id}}" }),
      new DocsTool("teamrun_add_teammate_to_chat", { chat_id: chatId, teammate_id: "{{reviewer.id}}" })
    ];
  }

  private static teammate(name: string, role: string, providerId: string, keep: string): DocsTool {
    return new DocsTool("teamrun_create_teammate", { name, role, provider_id: providerId }, keep);
  }

  private static idOf(output: string): string {
    const id = DocsTeam.ID.exec(output)?.[1];
    expect(id, output).toBeDefined();
    return String(id);
  }
}
