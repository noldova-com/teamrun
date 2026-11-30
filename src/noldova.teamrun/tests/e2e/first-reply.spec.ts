/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

const ANSWER: string = "First answer";

test("the first reply after Your first teammate comes from the teammate the members bar shows, under its name and initials", async ({ app }) => {
  const page = await app.openChatAsync();
  const member = page.locator("nol-teamrun-conversation-members .nol-teamrun-member");
  await expect(member).toHaveCount(1, { timeout: 60_000 });

  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}${ANSWER}`);
  const reply = page.locator("nol-teamrun-history-message").filter({ has: page.getByText(ANSWER, { exact: true }) });
  await expect(reply).toHaveCount(1, { timeout: 60_000 });

  const shown = [await member.getAttribute("aria-label"), (await member.locator("nol-avatar").textContent())?.trim()];
  const header = [(await reply.locator(".nol-message-author").textContent())?.trim(), (await reply.locator(".nol-message-avatar").textContent())?.trim()];
  expect(shown, "the members bar's teammate, by name and initials").toEqual([expect.any(String), expect.any(String)]);
  expect(header, "the reply's name and avatar initials against the members bar's teammate").toEqual(shown);
  expect(app.unexpectedFailures).toEqual([]);
});
