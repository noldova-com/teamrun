/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import { type Page, expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { GitRepository } from "../fixtures/git-repository.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Git {
  public static readonly DOUBLE: string = path.join(import.meta.dirname, "..", "fixtures", "github-double.ts");
  public static readonly CODE: string = "E2ED-0002";
  public static readonly ACCOUNT: string = "nol-git-accounts [data-setting='git.account.git-github.account']";
  public static readonly PULL: string = "https://github.com/octocat/hello-world/pull/42";
  public static readonly ASK: string = "Open a pull request for the greeting fix.";
  public static readonly RUN: string = "https://github.com/octocat/hello-world/actions/runs/9001";
  public static readonly COMMIT: string = "https://github.com/octocat/hello-world/commit/4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b";
  public static readonly CHECK: string = "Did the checks pass on the greeting fix?";
  public static readonly CHECKED: string = `Yes: [the CI run](${Git.RUN}) passed on [the fix's commit](${Git.COMMIT}).`;
  public static readonly BRANCH: string = "https://github.com/octocat/hello-world/tree/fix-greeting";
  public static readonly WHERE: string = "Where is the greeting fix?";
  public static readonly THERE: string = `It's on [its own branch](${Git.BRANCH}), ready to merge.`;
  public static readonly REMOTE: string = "https://github.com/octocat/hello-world.git";
  public static readonly TITLE: string = "Site work";
  public static readonly FAILED_CHECK: string = "Test";

  public static async signInAsync(app: TeamRunApp, scene: DocsScene): Promise<Page> {
    const log = path.join(app.work, "github.log");
    const variables = { ...scene.variablesIn(app.work), TEAMRUN_GITHUB_DOUBLE_CODE: Git.CODE, TEAMRUN_GITHUB_DOUBLE_LOG: log };
    const page = await app.openChatAsync(variables, [Git.DOUBLE], DocsScene.SHOT_SWITCHES);
    await app.electronApp.evaluate(({ shell }) => {
      shell.openExternal = (): Promise<void> => Promise.resolve();
    });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await TeamRunApp.chooseSettingsPageAsync(page, "Accounts and hosts");
    await page.locator(Git.ACCOUNT).getByRole("button", { name: "Sign in", exact: true }).click({ timeout: 30_000 });
    const section = page.getByRole("dialog", { name: "Sign in to GitHub" }).locator(".nol-git-github-setting");
    await section.getByRole("button", { name: "Sign in to GitHub", exact: true }).click({ timeout: 30_000 });
    await expect(section.locator(".nol-git-github-code")).toHaveText(Git.CODE, { timeout: 30_000 });
    writeFileSync(`${log}.approved`, "");
    await expect(section.getByRole("heading", { name: "Octo E2E", exact: true })).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    return page;
  }
}

test("the git page's shots: a reply's pull request chip, then a run's, a commit's and a branch's chips, each with its card open", async ({ app }) => {
  const scene = new DocsScene().reply(Git.ASK, `I opened [the greeting fix](${Git.PULL}) for review.`).reply(Git.CHECK, Git.CHECKED).reply(Git.WHERE, Git.THERE);
  const page = await Git.signInAsync(app, scene);
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();

  await app.sendAsync(Git.ASK);
  await ChatDocks.collapseDockAsync(page, "Left");
  await ChatDocks.collapseDockAsync(page, "Right");
  const chip = page.locator("a.nol-link-reference-chip").filter({ visible: true }).last();
  await expect(chip).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, { timeout: 60_000 });
  const card = page.locator("nol-link-reference-card:not(.nol-link-reference-card-in-message)").filter({ visible: true });
  const showCardAsync = async (): Promise<void> => {
    await page.mouse.move(0, 0);
    await chip.hover();
    await expect(card.locator(".nol-link-reference-card-title")).toHaveText("Fix the greeting", { timeout: 10_000 });
  };
  await DocsShot.takeAsync(page, "git-chip", null, showCardAsync);

  await page.mouse.move(0, 0);
  await app.sendAsync(Git.CHECK);
  const checked = page.locator("nol-teamrun-history-message").filter({ hasText: "passed on" }).last();
  const run = checked.locator(`a.nol-link-reference-chip[href='${Git.RUN}']`);
  const commit = checked.locator(`a.nol-link-reference-chip[href='${Git.COMMIT}']`);
  await expect(run).toBeVisible({ timeout: 60_000 });
  await expect(commit).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, { timeout: 60_000 });
  const showRunAsync = async (): Promise<void> => {
    await page.mouse.move(0, 0);
    await run.hover();
    await expect(card.locator(".nol-link-reference-card-title")).toHaveText("CI", { timeout: 10_000 });
  };
  await DocsShot.takeAsync(page, "git-run-card", null, showRunAsync);
  const showCommitAsync = async (): Promise<void> => {
    await page.mouse.move(0, 0);
    await commit.hover();
    await expect(card.locator(".nol-link-reference-card-title")).toHaveText("Fix the greeting", { timeout: 10_000 });
  };
  await DocsShot.takeAsync(page, "git-commit-card", null, showCommitAsync);

  await page.mouse.move(0, 0);
  await app.sendAsync(Git.WHERE);
  const branch = page.locator("nol-teamrun-history-message").filter({ hasText: "ready to merge" }).last().locator(`a.nol-link-reference-chip[href='${Git.BRANCH}']`);
  await expect(branch).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0, { timeout: 60_000 });
  const showBranchAsync = async (): Promise<void> => {
    await page.mouse.move(0, 0);
    await branch.hover();
    await expect(card).toContainText("fix-greeting", { timeout: 10_000 });
    await expect(card).toContainText("Fix the greeting");
  };
  await DocsShot.takeAsync(page, "git-branch-card", null, showBranchAsync);
  expect(app.unexpectedFailures).toEqual([]);
});

test("the git page's shot of a failed check's page: the run's jobs, Re-run, the failed job's steps and the failed step's log at its error", async ({ app }) => {
  const page = await Git.signInAsync(app, new DocsScene());
  const repository = GitRepository.create(app.work);
  repository.git("remote", "add", "origin", Git.REMOTE);
  repository.git("switch", "--quiet", "--create", "fix-greeting");
  app.run(["teamrun", "new-chat", app.openFolder(repository.folder), "--title", Git.TITLE, "--json"]);
  await ChatDocks.showChatAsync(page, Git.TITLE);
  await TeamRunApp.showTabAsync(page, "Git");

  await page.locator("nol-git-github-host-row .check.failed").getByRole("button", { name: Git.FAILED_CHECK, exact: true }).click({ timeout: 60_000 });
  const run = page.locator("nol-git-github-run").filter({ visible: true });
  await expect(run.locator(".job.on .name")).toHaveText(Git.FAILED_CHECK, { timeout: 60_000 });
  await expect(run.locator("nol-git-github-run-log")).toContainText("Process completed with exit code 1.", { timeout: 60_000 });
  await expect(run.getByRole("button", { name: "Re-run", exact: true })).toBeEnabled();
  await ChatDocks.collapseDockAsync(page, "Left");
  await ChatDocks.collapseDockAsync(page, "Right");
  await page.mouse.move(0, 0);
  await DocsShot.takeAsync(page, "git-check-log", run);
  expect(app.unexpectedFailures).toEqual([]);
});
