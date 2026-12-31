/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { HeldAnswer } from "./fixtures/held-answer.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

test("a reply that ends while another page covers its chat is listed as finished until the chat is in view again", async ({ app }) => {
  await HeldAnswer.duringAsync(today => HeldAnswer.duringAsync(settings => HeldAnswer.duringAsync(organization =>
    HeldAnswer.duringAsync(other => HeldAnswer.duringAsync(front => HeldAnswer.duringAsync(async later => {
    const scene = new DocsScene().hold("Covered by Today", "The first answer.", today).hold("Covered by Settings", "The second answer.", settings)
      .hold("Covered by an organization", "The third answer.", organization).hold("Covered by another chat", "The fourth answer.", other)
      .hold("Answer while this chat is in front", "The fifth answer.", front).hold("Answer in the other chat", "The sixth answer.", later);
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    const team = await DocsTeam.seedAsync(app, page, scene);
    const projectId = /"id":\s*"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "list-projects", "--json"]))?.[1] ?? "";
    app.run(["teamrun", "new-chat", projectId, "--title", "Other chat", "--json"]);
    const list = page.getByRole("region", { name: "Today", exact: true });
    const finished = list.getByRole("region", { name: /^Finished/u });
    const showTodayAsync = async (): Promise<void> => {
      await page.getByRole("button", { name: /^Today(, \d+)?$/u }).first().click();
      await expect(list).toBeVisible();
    };
    const askAsync = async (title: string, asked: string, held: HeldAnswer): Promise<Locator> => {
      const panel = await DocsTeam.openAsync(page, title);
      await app.sendAsync(asked);
      await expect(panel.getByText(asked, { exact: true })).toBeVisible({ timeout: 60_000 });
      await expect.poll(() => held.isHeld, { timeout: 60_000 }).toBe(true);
      return panel;
    };
    const endAsync = async (held: HeldAnswer, answer: string): Promise<void> => {
      held.release();
      await expect.poll(() => app.run(["teamrun", "list-messages", team.chatId, "--json"]), TeamRunApp.pollOf(60_000))
        .toMatch(new RegExp(`^0 .*"author":"Provider","inReplyTo":"[^"]+","status":"Completed","details":(?:(?!"author":).)*"${answer}"`, "su"));
    };
    const covers: readonly (readonly [string, string, HeldAnswer, () => Promise<void>, Locator])[] = [
      ["Covered by Today", "The first answer.", today, showTodayAsync, list],
      ["Covered by Settings", "The second answer.", settings, () => page.getByRole("button", { name: "Settings", exact: true }).click(),
        TeamRunApp.tabOf(page, "Settings")],
      ["Covered by an organization", "The third answer.", organization,
        () => page.getByRole("treeitem", { name: DocsTeam.ORGANIZATION }).first().click(),
        TeamRunApp.tabOf(page, DocsTeam.ORGANIZATION)],
      ["Covered by another chat", "The fourth answer.", other, async () => void await DocsTeam.openAsync(page, "Other chat"),
        TeamRunApp.tabOf(page, "Other chat")]
    ];
    for (const [asked, answer, held, coverAsync, cover] of covers) {
      const panel = await askAsync(DocsTeam.CHAT, asked, held);
      await coverAsync();
      await expect(cover).toBeVisible();
      await expect(panel).toBeHidden();

      await endAsync(held, answer);
      await expect(cover).toBeVisible();
      await showTodayAsync();

      const unfold = finished.getByRole("button", { name: /^Finished/u, expanded: false });
      await expect(finished, `${asked}: the reply is listed`).toBeVisible({ timeout: 60_000 });
      if (await unfold.isVisible())
        await unfold.click();
      await expect(finished.getByRole("listitem")).toHaveCount(1);
      await DocsTeam.openAsync(page, DocsTeam.CHAT);
      await showTodayAsync();
      await expect(finished, `${asked}: the reply was seen`).toHaveCount(0);
    }
    await askAsync("Other chat", "Answer in the other chat", later);
    const panel = await askAsync(DocsTeam.CHAT, "Answer while this chat is in front", front);
    await endAsync(front, "The fifth answer.");
    await expect(panel.getByText("The fifth answer.", { exact: true })).toBeVisible();
    await showTodayAsync();
    later.release();
    await expect(finished.getByRole("listitem").filter({ hasText: "The sixth answer." })).toHaveCount(1, { timeout: 60_000 });
    await expect(finished.getByRole("listitem"), "the reply that ended in view isn't listed").toHaveCount(1);
    expect(app.unexpectedFailures).toEqual([]);
  }))))));
});
