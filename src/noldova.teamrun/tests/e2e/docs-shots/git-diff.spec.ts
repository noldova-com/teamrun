/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import path from "node:path";

import { type Page, expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { GitRepository } from "../fixtures/git-repository.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class GitDiff {
  public static readonly FOLDER: string = "src/app";
  public static readonly FILE: string = "greeting.ts";
  public static readonly OTHER_FILE: string = "format.ts";
  public static readonly BEFORE: string = GitDiff.greetingOf("  return \"Hello \" + name;", "    return \"evening\";", "weekday: \"short\"");
  public static readonly AFTER: string = GitDiff.greetingOf("  return `Hello, ${name.trim()}!`;", "    return \"night\";", "weekday: \"long\"");
  public static readonly STAGED: string = GitDiff.greetingOf("  return `Hello, ${name.trim()}!`;", "    return \"evening\";", "weekday: \"short\"");
  public static readonly FORMAT_BEFORE: string = "export const locale = \"en\";\n";
  public static readonly FORMAT_AFTER: string = "export const locale = \"en-GB\";\n";

  public static async openAsync(app: TeamRunApp, hasStaged: boolean): Promise<Page> {
    const page = await app.openChatAsync(new DocsScene().variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
    const repository = GitRepository.create(app.work);
    mkdirSync(path.join(repository.folder, GitDiff.FOLDER), { recursive: true });
    repository.write(`${GitDiff.FOLDER}/${GitDiff.FILE}`, GitDiff.BEFORE);
    repository.write(`${GitDiff.FOLDER}/${GitDiff.OTHER_FILE}`, GitDiff.FORMAT_BEFORE);
    repository.git("add", ".");
    repository.git("commit", "--quiet", "--message=Greet the visitor");
    repository.write(`${GitDiff.FOLDER}/${GitDiff.FILE}`, GitDiff.AFTER);
    repository.write(`${GitDiff.FOLDER}/${GitDiff.OTHER_FILE}`, GitDiff.FORMAT_AFTER);
    if (hasStaged)
      GitDiff.stagePart(repository);
    const opened = app.run(["teamrun", "open-folder", repository.folder, "--json"]);
    const projectId = /"id":"([0-9a-f-]{36})"/.exec(opened)?.[1];
    expect(projectId, opened).toBeDefined();
    app.run(["teamrun", "new-chat", String(projectId), "--title", "Site work", "--json"]);
    await page.getByRole("treeitem", { name: /Site work/ }).first().click({ timeout: 60_000 });
    await TeamRunApp.showTabAsync(page, "Git");
    return page;
  }

  private static stagePart(repository: GitRepository): void {
    repository.write(`${GitDiff.FOLDER}/${GitDiff.FILE}`, GitDiff.STAGED);
    repository.git("add", `${GitDiff.FOLDER}/${GitDiff.FILE}`);
    repository.write(`${GitDiff.FOLDER}/${GitDiff.FILE}`, GitDiff.AFTER);
  }

  private static greetingOf(greeting: string, early: string, day: string): string {
    return ["import { locale } from \"./format.ts\";", "", "const hours = { morning: 5, noon: 12, evening: 18 };", "",
      "export function greet(name: string): string {", greeting, "}", "",
      "export function partOf(hour: number): string {", "  if (hour < hours.morning)", early, "  if (hour < hours.noon)", "    return \"morning\";",
      "  return hour < hours.evening ? \"afternoon\" : \"evening\";", "}", "", "export function today(date: Date): string {",
      `  return date.toLocaleDateString(locale, { ${day} });`, "}", ""].join("\n");
  }
}

test("the git page's shot of a diff's header: the file's path from the repository's top, with a folder's list of changed files open", async ({ app }) => {
  const page = await GitDiff.openAsync(app, false);
  await page.locator("nol-git-file-group .file", { hasText: GitDiff.FILE }).click({ timeout: 60_000 });
  const diff = page.locator("nol-git-diff-document").filter({ visible: true });
  await expect(diff.locator(".nol-address-bar-crumbs .nol-address-bar-segment").last()).toHaveText(new RegExp(`${GitDiff.FILE}$`, "u"), { timeout: 60_000 });
  await expect(diff.locator("noldova-diff-editor")).toContainText("name.trim()", { timeout: 60_000 });
  await ChatDocks.collapseDockAsync(page, "Left");
  const items = page.locator("button[nol-menu-item]");
  const showListAsync = async (): Promise<void> => {
    if (await items.count() === 0)
      await diff.locator(".nol-address-bar-crumbs .nol-address-bar-chevron").last().click();
    await expect(items.filter({ hasText: GitDiff.OTHER_FILE })).toBeVisible({ timeout: 10_000 });
  };
  await DocsShot.takeAsync(page, "git-diff-path", diff, showListAsync);
  expect(app.unexpectedFailures).toEqual([]);
});

test("the git page's shot of the marked file: in both groups, its Changes row marked while that diff is in front", async ({ app }) => {
  const page = await GitDiff.openAsync(app, true);
  const changed = page.getByRole("group", { name: "Changes", exact: true }).locator(".file", { hasText: GitDiff.FILE });
  const staged = page.getByRole("group", { name: "Staged", exact: true }).locator(".file", { hasText: GitDiff.FILE });

  await changed.click({ timeout: 60_000 });
  const diff = page.locator("nol-git-diff-document").filter({ visible: true });
  await expect(diff.locator("noldova-diff-editor")).toContainText("night", { timeout: 60_000 });
  await expect(changed.locator("[aria-current='true']")).toHaveCount(1, { timeout: 60_000 });
  await expect(staged).toBeVisible();
  await expect(staged.locator("[aria-current='true']")).toHaveCount(0);
  await ChatDocks.collapseDockAsync(page, "Right");
  await page.mouse.move(0, 0);
  await changed.locator(".name").blur();
  await expect(changed.locator(".name")).not.toBeFocused();
  await expect(changed.locator(".actions")).toBeHidden();
  await DocsShot.takeAsync(page, "git-marked-file");
  expect(app.unexpectedFailures).toEqual([]);
});
