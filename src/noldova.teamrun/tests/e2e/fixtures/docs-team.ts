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
  private static readonly SETUP: string = "Add Builder, Reviewer and Tester to the team, with Builder and Reviewer in the Trail notes chat.";
  private static readonly SET_UP: string = "Builder, Reviewer and Tester are added.";
  private static readonly ORGANIZE: string = "Organize Trail Notes: you lead the App team with Tester, and Reviewer is the Review team.";
  private static readonly ORGANIZED: string = "Trail Notes is organized.";
  private static readonly SEARCH_FIELD: string = "nol-window-row .nol-window-row-search";
  private static readonly SEARCH_PANE: string = ".cdk-overlay-container .nol-search-pane";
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
    scene.tools(DocsTeam.SETUP, DocsTeam.teammatesOf(providerId, chatId, setupId), DocsTeam.SET_UP).variablesIn(app.work);
    await DocsTeam.openAsync(page, DocsTeam.SETUP_CHAT);
    await DocsTeam.allowUntilAsync(app, page, DocsTeam.SETUP, DocsTeam.SET_UP);
    const listed = app.run(["teamrun", "list-teammates", "--json"]);
    scene.tools(DocsTeam.ORGANIZE, DocsTeam.organizationTools(DocsTeam.teammateId(listed, DocsTeam.BUILDER), DocsTeam.teammateId(listed, DocsTeam.REVIEWER),
      DocsTeam.teammateId(listed, DocsTeam.TESTER)), DocsTeam.ORGANIZED).variablesIn(app.work);
    await DocsTeam.allowUntilAsync(app, page, `@${DocsTeam.BUILDER} ${DocsTeam.ORGANIZE}`, DocsTeam.ORGANIZED);
    app.run(["teamrun", "delete-chat", setupId]);
    return new DocsTeam(chatId, folder, await DocsTeam.openAsync(page, DocsTeam.CHAT));
  }

  public static async openAsync(page: Page, title: string): Promise<Locator> {
    await page.getByRole("treeitem", { name: new RegExp(title, "u") }).first().click({ timeout: 60_000 });
    const panel = page.getByRole("tabpanel", { name: new RegExp(`^${title}(,|$)`, "u") });
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    return panel;
  }

  public static async runCommandAsync(page: Page, title: string): Promise<void> {
    await page.locator(DocsTeam.SEARCH_FIELD).click();
    await page.getByRole("combobox", { name: /^Search / }).fill(`>${title}`);
    await expect(page.locator(DocsTeam.SEARCH_PANE).getByRole("option").first()).toContainText(title);
    await page.keyboard.press("Enter");
  }

  private static async allowUntilAsync(app: TeamRunApp, page: Page, text: string, answer: string): Promise<void> {
    await app.sendAsync(text);
    const allow = page.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true });
    const done = page.getByText(answer, { exact: true });
    await expect.poll(async () => {
      if (await allow.first().isVisible())
        await allow.first().click();
      return done.isVisible();
    }, { timeout: 120_000 }).toBe(true);
  }

  private static teammatesOf(providerId: string, chatId: string, setupId: string): readonly DocsTool[] {
    return [
      DocsTeam.teammate(DocsTeam.BUILDER, "Builds the app's features and fixes its bugs.", providerId, "builder"),
      DocsTeam.teammate(DocsTeam.REVIEWER, "Reviews each change before it merges and says what to fix.", providerId, "reviewer"),
      DocsTeam.teammate(DocsTeam.TESTER, "Tests the app and reports what fails, with the steps to see it.", providerId, "tester"),
      new DocsTool("teamrun_add_teammate_to_chat", { chat_id: chatId, teammate_id: "{{builder.id}}" }),
      new DocsTool("teamrun_add_teammate_to_chat", { chat_id: chatId, teammate_id: "{{reviewer.id}}" }),
      new DocsTool("teamrun_add_teammate_to_chat", { chat_id: setupId, teammate_id: "{{builder.id}}" })
    ];
  }

  private static teammateId(listed: string, name: string): string {
    const id = new RegExp(`"id":"([0-9a-f-]{36})","name":"${name}"`, "u").exec(listed)?.[1];
    expect(id, listed).toBeDefined();
    return String(id);
  }

  private static organizationTools(builder: string, reviewer: string, tester: string): readonly DocsTool[] {
    return [
      new DocsTool("teamrun_create_organization", { name: DocsTeam.ORGANIZATION }, "organization"),
      new DocsTool("teamrun_create_unit_type", { organization_id: "{{organization.id}}", name: "Team" }, "team"),
      new DocsTool("teamrun_create_unit", { organization_id: "{{organization.id}}", name: "App", type_id: "{{team.id}}", lead_id: builder }, "app"),
      new DocsTool("teamrun_create_unit", { organization_id: "{{organization.id}}", name: "Review", type_id: "{{team.id}}" }, "review"),
      new DocsTool("teamrun_place_teammate", { organization_id: "{{organization.id}}", teammate_id: tester, under_unit_id: "{{app.id}}" }),
      new DocsTool("teamrun_place_teammate", { organization_id: "{{organization.id}}", teammate_id: reviewer, under_unit_id: "{{review.id}}" })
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
