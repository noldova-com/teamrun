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
const PLAN: string = "Trip plan";
const ROUTE: string = "Route notes";
const GEAR: string = "Gear list";
const HUTS: string = "Hut bookings";
const LIST: string = "List the chats.";
const ID: RegExp = /"id":"([0-9a-f-]{36})"/u;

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

test("a double-click, Ctrl+Enter or Cmd+Enter on a link to a chat in a reply keeps its tab, and a click opens a preview", async ({ app }, testInfo) => {
  const scene = new DocsScene();
  const page = await app.openChatAsync(scene.variablesIn(app.work));
  const ids = [ROUTE, GEAR, HUTS, PLAN].map(t => ID.exec(app.run(["teamrun", "new-chat", "--title", t, "--json"]))?.[1]);
  scene.reply(LIST, `The chats are ${ids.slice(0, 3).join(", ")}.`).variablesIn(app.work);
  const tabs = new KeptTabs(page);
  const plan = await DocsTeam.openAsync(page, PLAN);
  await app.sendAsync(LIST);

  await tabs.doubleClickAsync(plan.getByRole("link", { name: ROUTE, exact: true }));
  await tabs.expectKeptAsync(ROUTE);
  await expect(tabs.tabOf(ROUTE)).toHaveAttribute("aria-selected", "true");
  await testInfo.attach("double-click", { body: await page.screenshot(), contentType: "image/png" });

  await DocsTeam.openAsync(page, PLAN);
  await plan.getByRole("link", { name: GEAR, exact: true }).press("ControlOrMeta+Enter");
  await tabs.expectKeptAsync(GEAR);

  await DocsTeam.openAsync(page, PLAN);
  await plan.getByRole("link", { name: HUTS, exact: true }).click();
  await tabs.expectPreviewAsync(HUTS);
  await tabs.expectKeptAsync(ROUTE);
  await tabs.expectKeptAsync(GEAR);
  expect(app.unexpectedFailures).toEqual([]);
});
