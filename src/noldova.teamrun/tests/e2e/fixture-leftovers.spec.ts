/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { ProcessControl } from "./fixtures/process-control.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const RUNTIME_LIMIT = 1_000;
const HELD_TEXT = "Renaming the parser's methods.";

test.use({ runtimeLimit: RUNTIME_LIMIT });

const sendHeldAsync = async (app: TeamRunApp): Promise<void> => {
  const page = await app.openChatAsync();
  await app.sendAsync(`${CodexDouble.HOLD_PREFIX}${HELD_TEXT}`);
  await expect(page.locator("nol-teamrun-history-message").filter({ has: page.getByText(HELD_TEXT, { exact: true }) })).toHaveCount(1, { timeout: 60_000 });
};

test("ends and names the programs of an app that left a reply running", async () => {
  const app = new TeamRunApp(false, RUNTIME_LIMIT);
  let started = app.runtimeProcesses();
  try {
    await sendHeldAsync(app);
    started = app.runtimeProcesses();
    ProcessControl.stopGroup(Number(app.electronApp.process().pid));
    await app.waitForExitAsync();
  }
  finally {
    await app.closeAsync(false);
  }

  expect(started).not.toEqual([]);
  expect(app.leftPrograms).not.toEqual([]);
  await expect.poll(() => TeamRunApp.aliveOf(started).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
});

test("fails a spec that passed its own checks once it left a reply running", async ({ app }) => {
  test.fail(true, "the app fixture fails this spec after it ends, from the runtime the spec left running; the spec's own checks pass");

  await sendHeldAsync(app);
});
