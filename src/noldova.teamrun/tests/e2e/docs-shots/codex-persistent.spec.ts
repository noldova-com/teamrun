/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { test } from "../fixtures/teamrun-app.fixture.ts";

class CodexPersistent {
  public static readonly NOTE: string = "Can run for hours and uses much more of your plan.";
  public static readonly ASK: string = "Keep the nightly build green and tell me when it passes.";
  public static readonly UPDATE: string = "The build is running: 3 of 12 suites passed so far. I'll look again once it ends.";
  public static readonly WAIT: string = "Waiting up to 1h 0m";
  public static readonly DONE: string = "The nightly build passed: all 12 suites are green.";
  public static readonly ITEMS: readonly object[] = [
    { id: "update", type: "agentMessage", text: CodexPersistent.UPDATE },
    { id: "wait", type: "sleep", durationMs: 3_600_000 }
  ];
}

test("the providers page's Codex shots: the Persistent effort's note in the Model and effort menu, and a reply's wait line", async ({ app }) => {
  const scene = new DocsScene().reply(CodexPersistent.ASK, CodexPersistent.DONE, CodexPersistent.ITEMS);
  const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
  const team = await DocsTeam.seedAsync(app, page, scene);
  scene.variablesIn(app.work);

  await team.panel.locator(".nol-teamrun-composer-picker").filter({ visible: true }).first().click({ timeout: 60_000 });
  const menu = page.getByRole("menu").filter({ hasText: "Persistent" });
  await expect(menu.getByText(CodexPersistent.NOTE, { exact: true })).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeAsync(page, "providers-codex-persistent", menu);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await app.sendAsync(`@${DocsTeam.BUILDER} ${CodexPersistent.ASK}`);
  const reply = team.panel.locator("nol-teamrun-history-message").filter({ hasText: CodexPersistent.DONE });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  const folded = reply.locator("[aria-expanded='false']").first();
  if (await reply.getByText(CodexPersistent.WAIT).count() === 0)
    await folded.click();
  await expect(reply.getByText(CodexPersistent.WAIT).first()).toBeVisible({ timeout: 60_000 });
  await DocsShot.takeRowAsync(page, "providers-codex-waiting", reply);
  expect(app.unexpectedFailures).toEqual([]);
});
