/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class ChatFlow {
  public static readonly WORD: string = "elevation";
  public static readonly BUILD: string = "Add an elevation field to each trail note.";
  public static readonly BUILT: string = "Each trail note now has an elevation in metres, shown under its distance.";
  public static readonly REVIEW: string = "Review the new field.";
  public static readonly REVIEWED: string = "It reads well. Round the elevation to whole metres before showing it.";
  public static readonly TESTS: string = "Run the tests and tell me what fails.";
  public static readonly COUNT: string = "echo \"3 trails, 12.4 km in all\"";
  public static readonly STEPS: readonly object[] = [
    { id: "read", type: "commandExecution", command: "cat src/shared/trail.ts", cwd: "/home/you/trail-notes", status: "completed", exitCode: 0,
      aggregatedOutput: "export interface Trail { name: string; distance: number; }", commandActions: [{ type: "read", path: "src/shared/trail.ts" }] },
    { id: "test", type: "commandExecution", command: "npm test", cwd: "/home/you/trail-notes", status: "completed", exitCode: 0,
      aggregatedOutput: "12 passing", commandActions: [{ type: "unknown", command: "npm test" }] }
  ];
}

test("the chats, approving, terminals and projects pages' shots: a message search, one while the index is made again, a reply's steps, a permission card, a Run block and Rewind",
  async ({ app }) => {
    const scene = new DocsScene().reply(ChatFlow.BUILD, ChatFlow.BUILT, ChatFlow.STEPS).reply(ChatFlow.REVIEW, ChatFlow.REVIEWED)
      .command(ChatFlow.TESTS, "npm test", "Two tests fail.");
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
    const team = await DocsTeam.seedAsync(app, page, scene);
    scene.variablesIn(app.work);

    await app.sendAsync(`@${DocsTeam.BUILDER} ${ChatFlow.BUILD}`);
    const built = team.panel.locator("nol-teamrun-history-message").filter({ hasText: ChatFlow.BUILT });
    await expect(built).toBeVisible({ timeout: 60_000 });
    await expect(built.getByRole("button", { name: "Show stats", exact: true, includeHidden: true })).toBeAttached({ timeout: 60_000 });
    await built.locator(".activity-toggle").click();
    await expect(built.locator(".activity-toggle")).toHaveAttribute("aria-expanded", "true");
    await built.locator("[aria-expanded='false']").first().click();
    await built.getByRole("button", { name: "Ran a command", exact: true }).click({ timeout: 60_000 });
    await expect(built.getByText("npm test").first()).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeRowAsync(page, "approving-reply", built);

    await app.sendAsync(`@${DocsTeam.REVIEWER} ${ChatFlow.REVIEW}`);
    await expect(team.panel.getByText(ChatFlow.REVIEWED, { exact: true })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Search chats, messages, commands and settings/u }).click();
    const search = page.getByRole("combobox", { name: /^Search / });
    await expect(search).toBeFocused();
    await search.fill(ChatFlow.WORD);
    const pane = page.locator(".cdk-overlay-container .nol-search-pane");
    await pane.locator(".nol-search-filter[data-source='teamrun.messages']").click();
    await expect(pane.getByRole("option")).toHaveCount(3, { timeout: 60_000 });
    await search.hover();
    const cut = page.locator(".cdk-overlay-container nol-tooltip");
    await expect(async () => {
      if (await cut.count() > 0)
        await page.keyboard.press("Escape");
      await expect(cut).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 30_000 });
    await expect(pane.getByRole("option")).toHaveCount(3);
    await DocsShot.takeAsync(page, "chats-search", pane);
    const pasted = `${ChatFlow.BUILD} ${ChatFlow.BUILT} ${ChatFlow.REVIEW} ${ChatFlow.REVIEWED} ${ChatFlow.TESTS} ${ChatFlow.BUILD}`;
    await search.fill(pasted);
    await expect(pane.getByRole("alert")).toHaveText("Search takes up to 256 characters.");
    await expect(pane.locator(".nol-quick-input-empty")).toBeVisible();
    await expect(pane.getByRole("option")).toHaveCount(0);
    await expect(search).toHaveValue(pasted);
    await search.hover();
    await DocsShot.takeAsync(page, "chats-search-too-long", pane);
    await search.fill(ChatFlow.WORD);
    await expect(pane.getByRole("option")).toHaveCount(3, { timeout: 60_000 });
    await expect(async () => {
      await page.keyboard.press("Escape");
      await expect(search).toBeHidden({ timeout: 1_000 });
    }).toPass({ timeout: 30_000 });

    app.oweSearchIndex();
    await page.getByRole("button", { name: /^Search chats, messages, commands and settings/u }).click();
    await expect(search).toBeFocused();
    await search.fill(DocsTeam.CHAT);
    await expect(pane.getByRole("option").filter({ hasText: "Messages can't be searched right now" })).toBeVisible({ timeout: 60_000 });
    await expect(pane.getByRole("option").filter({ hasText: DocsTeam.CHAT }).first()).toBeVisible();
    await search.hover();
    await DocsShot.takeAsync(page, "troubleshooting-search-not-ready", pane);
    await expect(async () => {
      await page.keyboard.press("Escape");
      await expect(search).toBeHidden({ timeout: 1_000 });
    }).toPass({ timeout: 30_000 });

    const asked = team.panel.locator("nol-teamrun-history-message").filter({ hasText: ChatFlow.BUILD }).first();
    await asked.hover();
    await asked.getByRole("button", { name: "Rewind to here", exact: true }).click();
    const rewind = page.getByRole("dialog", { name: "Rewind the chat" });
    await expect(rewind.getByRole("checkbox").first()).toBeChecked({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "projects-rewind", rewind);
    await page.keyboard.press("Escape");
    await expect(rewind).toBeHidden();

    await app.sendAsync(`@${DocsTeam.BUILDER} ${ChatFlow.TESTS}`);
    const card = page.locator("nol-permission-card");
    await expect(card).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "approving-card", card);
    await card.getByRole("button", { name: "Deny" }).click();
    await expect(card).toBeHidden({ timeout: 60_000 });

    for (const profile of [".bash_profile", ".bashrc"])
      writeFileSync(path.join(app.home, profile), "PS1='trail-notes $ '\n");
    await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Count them with:\n\n\`\`\`bash\n${ChatFlow.COUNT}\n\`\`\``);
    const run = team.panel.getByRole("button", { name: /^Run bash command/u });
    await run.click({ timeout: 60_000 });
    const terminal = team.panel.locator("nol-teamrun-inline-terminal");
    await expect(terminal).toContainText("12.4 km in all", { timeout: 60_000 });
    await DocsShot.takeRowAsync(page, "terminals-run", team.panel.locator("nol-teamrun-history-message").filter({ hasText: "Count them with" }).last());
    expect(app.unexpectedFailures).toEqual([]);
  });
