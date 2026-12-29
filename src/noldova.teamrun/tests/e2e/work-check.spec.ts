/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, type Locator, type Page } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { LocalModelServer } from "./fixtures/local-model-server.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const CHAT: string = "Cart";
const CHECKER: string = "Checker";
const ADD: string = "Add a teammate who checks.";
const ADDED: string = "The teammate is added.";
const ASK: string = "Keep the cart's total right.";
const DONE: string = "The total follows the items now.";
const FAULT: string = "An empty cart shows no total.";
const CONFIRMING: string = "For a fault that is still there";
const BEFORE: string = "export const total = () => 1;\n";
const AFTER: string = "export const total = items => items.length;\n";

const answerOf = (request: string): string => `\`\`\`json\n${JSON.stringify({
  what: "The cart's total follows its items.",
  why: "The old total stayed the same.",
  faults: request.includes(CONFIRMING) ? [] : [{ file: "cart.js", line: 1, fault: FAULT }],
  unsure: []
})}\n\`\`\``;

const addServerAsync = async (page: Page, address: string): Promise<void> => {
  const providers = page.locator("nol-teamrun-providers-view");
  await DocsTeam.runCommandAsync(page, "Manage providers");
  await providers.getByRole("button", { name: "Add provider", exact: true }).click({ timeout: 60_000 });
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='local']").click();
  await providers.getByRole("textbox", { name: "Server address", exact: true }).fill(address);
  const save = providers.locator(".nol-teamrun-add-save");
  await expect(save).toBeEnabled({ timeout: 60_000 });
  await save.click();
  await expect(save).toBeHidden({ timeout: 60_000 });
};

const openCartAsync = async (app: TeamRunApp, page: Page, folder: string): Promise<Locator> => {
  const projectId = /"id":"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "open-folder", folder, "--json"]))?.[1];
  app.run(["teamrun", "new-chat", String(projectId), "--title", CHAT, "--json"]);
  return DocsTeam.openAsync(page, CHAT);
};

test("a person has a reply's work checked by a teammate on a local model, its author settles the fault, both commands pass, and the person accepts it",
  async ({ app }) => {
    const server = await LocalModelServer.startAsync(answerOf);
    try {
      const folder = path.join(app.work, "cart");
      const file = path.join(folder, "cart.js");
      mkdirSync(folder);
      writeFileSync(file, BEFORE);
      writeFileSync(path.join(folder, "run.cjs"), "process.exit(0);\n");
      writeFileSync(path.join(folder, "package.json"), JSON.stringify({ name: "cart", scripts: { build: "node run.cjs", test: "node run.cjs" } }));
      const scene = new DocsScene()
        .reply(ASK, DONE, [{ id: "edit-1", type: "fileChange", status: "completed",
          changes: [{ path: file, kind: { type: "update", move_path: null }, diff: `@@ -1 +1 @@\n-${BEFORE}+${AFTER}` }] }])
        .reply("2. Left: why you left it", "1. Fixed: an empty cart shows 0.");
      const page = await app.openChatAsync(scene.variablesIn(app.work));
      await addServerAsync(page, server.address);
      const listed = app.run(["teamrun", "list-providers", "--json"]);
      const providerId = /"id":"([^"]+)","kind":"local"/u.exec(listed)?.[1];
      expect(providerId, listed).toBeDefined();
      scene.tools(ADD, [new DocsTool("teamrun_create_teammate",
        { name: CHECKER, role: "Checks work.", provider_id: String(providerId), model: LocalModelServer.MODEL })], ADDED).variablesIn(app.work);
      const panel = await openCartAsync(app, page, folder);
      await app.sendAsync(ADD);
      await page.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true }).click({ timeout: 60_000 });
      await expect(panel.getByText(ADDED, { exact: true })).toBeVisible({ timeout: 60_000 });

      await app.sendAsync(ASK);
      await expect(panel.getByText(DONE, { exact: true })).toBeVisible({ timeout: 60_000 });
      writeFileSync(file, AFTER);
      await panel.getByRole("button", { name: "Have it checked", exact: true }).click({ timeout: 60_000 });
      expect(server.requests).toEqual([]);
      await page.getByRole("menuitemcheckbox", { name: /^Build and test/u }).click({ timeout: 60_000 });
      await page.getByRole("menuitem", { name: new RegExp(`^${CHECKER}`, "u") }).click();

      const card = panel.locator("nol-checked-card");
      await expect(card).toContainText(/It found 1 fault, and .+ settled it\./u, { timeout: 120_000 });
      await expect(card).toContainText("The build and the tests passed.", { timeout: 60_000 });
      await expect(card).toContainText("1 file, 1 line added, 1 removed");
      expect(server.requests.length).toBeGreaterThanOrEqual(2);
      expect(server.requests[0]).toContain("items.length");
      expect(readFileSync(file, "utf8")).toBe(AFTER);
      await card.getByRole("button", { name: "Accept", exact: true }).click();
      await expect(panel.getByText(`${CHECKER} checked it, and you accepted it.`, { exact: true })).toBeVisible({ timeout: 60_000 });
      await expect(card).toHaveCount(0);

      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await TeamRunApp.chooseSettingsPageAsync(page, "Private folders");
      await expect(page.locator("nol-teamrun-private-folders-page")).toContainText("No folder is on the list.", { timeout: 60_000 });
      expect(app.unexpectedFailures).toEqual([]);
    }
    finally {
      await server.closeAsync();
    }
  });
