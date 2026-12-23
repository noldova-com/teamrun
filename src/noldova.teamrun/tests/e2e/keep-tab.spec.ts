/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator, type Page } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { RunningCommand } from "./fixtures/running-command.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const PREVIEW: RegExp = /^Preview\b/u;
const ASKED: string = "Plan the trails.";
const ANSWER: string = "The trails are planned.";
const QUESTION: string = "Which trail comes first?";
const DOUBLE_CLICK: { readonly delay: number } = { delay: 60 };

const teammateOf = (page: Page, name: string): Locator =>
  page.getByRole("tree", { name: "Organizations", exact: true }).locator(".nol-teamrun-teammate-name", { hasText: name }).first();

const tabOf = (page: Page, name: string): Locator => page.getByRole("tab", { name: new RegExp(`^${name}(,|$)`, "u"), includeHidden: true });

const unfoldAsync = async (page: Page, name: string): Promise<void> => {
  const closed = page.getByRole("tree", { name: "Organizations", exact: true })
    .locator("[role='treeitem'][aria-expanded='false'] .nol-teamrun-twistie").first();
  await expect(async () => {
    if (await closed.isVisible())
      await closed.click({ timeout: 1_000 });
    await expect(teammateOf(page, name)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
};

const expectTabAsync = async (page: Page, name: string, isPreview: boolean): Promise<void> => {
  const tab = tabOf(page, name);
  await expect(tab).toBeVisible({ timeout: 60_000 });
  if (isPreview)
    await expect(tab).toHaveAccessibleDescription(PREVIEW);
  else
    await expect(tab).not.toHaveAccessibleDescription(PREVIEW);
};

test("a double-click keeps the tab of a teammate without a chat yet and of a question from another chat, and a click opens a preview the next click takes over",
  async ({ app }, testInfo) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    await DocsTeam.seedAsync(app, page, scene);
    for (const name of [DocsTeam.REVIEWER, DocsTeam.TESTER, DocsTeam.BUILDER])
      await unfoldAsync(page, name);

    await teammateOf(page, DocsTeam.REVIEWER).dblclick(DOUBLE_CLICK);
    await expectTabAsync(page, DocsTeam.REVIEWER, false);
    await teammateOf(page, DocsTeam.TESTER).click();
    await expectTabAsync(page, DocsTeam.TESTER, true);
    await teammateOf(page, DocsTeam.BUILDER).click();
    await expectTabAsync(page, DocsTeam.BUILDER, true);
    await expect(tabOf(page, DocsTeam.TESTER)).toHaveCount(0);
    await expectTabAsync(page, DocsTeam.REVIEWER, false);
    await testInfo.attach("teammates", { body: await page.screenshot(), contentType: "image/png" });

    scene.tools(ASKED, [new DocsTool("teamrun_flag_for_person", { line: QUESTION })], ANSWER).variablesIn(app.work);
    await app.sendAsync(ASKED);
    await expect(page.getByText(ANSWER, { exact: true })).toBeVisible({ timeout: 60_000 });
    await RunningCommand.closeTabAsync(tabOf(page, DocsTeam.BUILDER), DocsTeam.BUILDER);
    await DocsTeam.openAsync(page, DocsTeam.CHAT);
    await page.locator("nol-teamrun-person-flags .elsewhere .line", { hasText: QUESTION }).dblclick(DOUBLE_CLICK);
    await expect(tabOf(page, DocsTeam.BUILDER)).toHaveAttribute("aria-selected", "true", { timeout: 60_000 });
    await testInfo.attach("question", { body: await page.screenshot(), contentType: "image/png" });
    await expectTabAsync(page, DocsTeam.BUILDER, false);
    expect(app.unexpectedFailures).toEqual([]);
  });
