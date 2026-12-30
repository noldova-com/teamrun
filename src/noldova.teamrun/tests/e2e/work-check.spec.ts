/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CheckedCart } from "./fixtures/checked-cart.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { LocalModelServer } from "./fixtures/local-model-server.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const CHECKER: string = "Checker";
const ADD: string = "Add a teammate who checks.";
const ADDED: string = "The teammate is added.";
const ASK: string = "Keep the cart's total right.";
const DONE: string = "The total follows the items now.";
const BEFORE: string = "export const total = () => 1;\n";
const AFTER: string = "export const total = items => items.length;\n";

test("a person has a reply's work checked by a teammate on a local model, its author settles the fault, both commands pass, and the person accepts it",
  async ({ app }) => {
    const server = await LocalModelServer.startAsync(t => CheckedCart.answerOf(t));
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
      await CheckedCart.addServerAsync(page, server.address);
      const listed = app.run(["teamrun", "list-providers", "--json"]);
      const providerId = /"id":"([^"]+)","kind":"local"/u.exec(listed)?.[1];
      expect(providerId, listed).toBeDefined();
      scene.tools(ADD, [new DocsTool("teamrun_create_teammate",
        { name: CHECKER, role: "Checks work.", provider_id: String(providerId), model: LocalModelServer.MODEL })], ADDED).variablesIn(app.work);
      const panel = await CheckedCart.openAsync(app, page, folder);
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
