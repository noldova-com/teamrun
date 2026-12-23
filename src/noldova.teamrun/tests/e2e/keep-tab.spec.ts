/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { KeptTabs } from "./fixtures/kept-tabs.ts";
import { RunningCommand } from "./fixtures/running-command.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const ASKED: string = "Plan the trails.";
const ANSWER: string = "The trails are planned.";
const QUESTION: string = "Which trail comes first?";

test("a double-click keeps the tab of a teammate without a chat yet and of a question from another chat, and a click opens a preview the next click takes over",
  async ({ app }, testInfo) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    await DocsTeam.seedAsync(app, page, scene);
    const tabs = new KeptTabs(page);
    for (const name of [DocsTeam.REVIEWER, DocsTeam.TESTER, DocsTeam.BUILDER])
      await tabs.unfoldAsync(name);

    await tabs.doubleClickAsync(tabs.teammateOf(DocsTeam.REVIEWER));
    await tabs.expectKeptAsync(DocsTeam.REVIEWER);
    await tabs.teammateOf(DocsTeam.TESTER).click();
    await tabs.expectPreviewAsync(DocsTeam.TESTER);
    await tabs.teammateOf(DocsTeam.BUILDER).click();
    await tabs.expectPreviewAsync(DocsTeam.BUILDER);
    await expect(tabs.tabOf(DocsTeam.TESTER)).toHaveCount(0);
    await tabs.expectKeptAsync(DocsTeam.REVIEWER);
    await testInfo.attach("teammates", { body: await page.screenshot(), contentType: "image/png" });

    scene.tools(ASKED, [new DocsTool("teamrun_flag_for_person", { line: QUESTION })], ANSWER).variablesIn(app.work);
    await app.sendAsync(ASKED);
    await expect(page.getByText(ANSWER, { exact: true })).toBeVisible({ timeout: 60_000 });
    await RunningCommand.closeTabAsync(tabs.tabOf(DocsTeam.BUILDER), DocsTeam.BUILDER);
    await DocsTeam.openAsync(page, DocsTeam.CHAT);
    await tabs.doubleClickAsync(page.locator("nol-teamrun-person-flags .elsewhere .line", { hasText: QUESTION }));
    await expect(tabs.tabOf(DocsTeam.BUILDER)).toHaveAttribute("aria-selected", "true", { timeout: 60_000 });
    await testInfo.attach("question", { body: await page.screenshot(), contentType: "image/png" });
    await tabs.expectKeptAsync(DocsTeam.BUILDER);
    expect(app.unexpectedFailures).toEqual([]);
  });
