/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator } from "playwright/test";

import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsTool } from "../fixtures/docs-tool.ts";
import { HeldAnswer } from "../fixtures/held-answer.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class Asked {
  public static readonly DISTANCE: string = "Add a distance field to each trail note.";
  public static readonly MAP: string = "Show the huts on a map.";
  public static readonly PHOTOS: string = "Turn the photos the right way up.";
  public static readonly SEARCH: string = "Find a trail by the name of its hut.";
  public static readonly NOTES: string = "Draft the release notes.";
  public static readonly DISTANCE_DONE: string = "Each trail note has a distance field.";
  public static readonly PHOTOS_DONE: string = "Every photo is the right way up.";
  public static readonly SEARCH_DONE: string = "The search finds a trail by its hut.";
  public static readonly LINE: string = "Which version should the release notes name?";
}

class AskedChat {
  public readonly title: string;
  public readonly teammate: string;
  public readonly asked: string;

  public constructor(title: string, teammate: string, asked: string) {
    this.title = title;
    this.teammate = teammate;
    this.asked = asked;
  }
}

test("the Today page's shot: a request and a flag that need the person, one that goes on and two that finished off screen", async ({ app }) => {
  await HeldAnswer.duringAsync(distance => HeldAnswer.duringAsync(photos => HeldAnswer.duringAsync(async search => {
    const scene = new DocsScene().hold(Asked.DISTANCE, Asked.DISTANCE_DONE, distance).ask(Asked.MAP, "npm install leaflet")
      .hold(Asked.PHOTOS, Asked.PHOTOS_DONE, photos).hold(Asked.SEARCH, Asked.SEARCH_DONE, search)
      .tools(Asked.NOTES, [new DocsTool("teamrun_flag_for_person", { line: Asked.LINE })], "The release notes are drafted.");
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SHOT_SWITCHES);
    await DocsTeam.seedAsync(app, page, scene);
    const projectId = /"id":\s*"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "list-projects", "--json"]))?.[1] ?? "";
    const chats: readonly AskedChat[] = [
      new AskedChat("Release notes", DocsTeam.REVIEWER, Asked.NOTES), new AskedChat("Offline search", DocsTeam.TESTER, Asked.SEARCH),
      new AskedChat("Photo upload", DocsTeam.BUILDER, Asked.PHOTOS), new AskedChat("Hut map", DocsTeam.REVIEWER, Asked.MAP)
    ];
    for (const chat of chats)
      app.run(["teamrun", "new-chat", projectId, "--title", chat.title, "--teammate", chat.teammate, "--json"]);
    for (const chat of chats) {
      const panel = await DocsTeam.openAsync(page, chat.title);
      await app.sendAsync(chat.asked);
      if (chat.asked === Asked.NOTES)
        await expect(panel.getByText("The release notes are drafted.", { exact: true })).toBeVisible({ timeout: 120_000 });
      else
        await expect(panel.getByText(chat.asked, { exact: true })).toBeVisible({ timeout: 60_000 });
    }
    await DocsTeam.openAsync(page, DocsTeam.CHAT);
    await app.sendAsync(Asked.DISTANCE);

    const explorer = page.getByRole("button", { name: "Today, 2", exact: true });
    await expect(explorer).toBeVisible({ timeout: 60_000 });
    await explorer.click();
    const today = page.getByRole("region", { name: "Today", exact: true });
    const listed = (name: RegExp): Locator => today.getByRole("region", { name }).getByRole("listitem");
    const finished = (answer: string): Locator => listed(/^Finished/u).getByRole("button", { name: answer, exact: true });
    await expect(listed(/^Working now/u)).toHaveCount(3, { timeout: 60_000 });
    search.release();
    await today.getByRole("button", { name: "Finished 1", exact: true }).click({ timeout: 60_000 });
    await expect(finished(Asked.SEARCH_DONE)).toBeVisible({ timeout: 60_000 });
    photos.release();
    await expect(finished(Asked.PHOTOS_DONE)).toBeVisible({ timeout: 60_000 });
    expect((await listed(/^Finished/u).getByRole("button").allInnerTexts()).toSorted()).toEqual([Asked.SEARCH_DONE, Asked.PHOTOS_DONE].toSorted());
    await expect(listed(/^Needs you/u)).toHaveCount(2);
    await expect(listed(/^Working now/u)).toHaveCount(1);
    await DocsShot.takeAsync(page, "today", today);

    const needs = listed(/^Needs you/u);
    const review = needs.getByRole("button", { name: "Review", exact: true });
    await expect(async () => {
      if (await needs.count() > 1) {
        if (await review.isVisible())
          await review.click({ timeout: 2_000 });
        await needs.getByRole("button", { name: "Allow", exact: true }).click({ timeout: 2_000 });
      }
      await expect(needs).toHaveCount(1, { timeout: 2_000 });
    }, "allows the request, which a row ignores right after its buttons change").toPass({ timeout: 60_000 });
    await finished(Asked.SEARCH_DONE).click();
    const opened = page.getByRole("tabpanel", { name: /^Offline search(,|$)/u });
    await expect(opened.getByRole("feed", { name: "Messages" }).getByText(Asked.SEARCH_DONE, { exact: true })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Today, 1", exact: true }).click();
    await expect(finished(Asked.SEARCH_DONE)).toHaveCount(0, { timeout: 60_000 });
    distance.release();
    await expect(finished(Asked.DISTANCE_DONE)).toBeVisible({ timeout: 60_000 });
    await expect(listed(/^Working now/u)).toHaveCount(0);
    expect(app.unexpectedFailures).toEqual([]);
  })));
});
