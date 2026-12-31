/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { MadeUpCard } from "./fixtures/made-up-card.ts";
import { PermissionAnswers } from "./fixtures/permission-answers.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

test("allowing until an answer comes clicks a card once and keeps looking while its answer is held", async ({ app }) => {
  const page = await app.openChatAsync();
  const shown = await MadeUpCard.showAsync(page, false);
  let looks = 0;
  await PermissionAnswers.allowUntilAsync(page, async () => {
    looks++;
    if (looks === 3)
      await shown.removeAsync();
    return looks > 3;
  }, 120_000);

  expect(await shown.clicksAsync()).toBe(1);
  expect(app.unexpectedFailures).toEqual([]);
});

test("allowing until an answer comes looks for it again when a card goes away under the pointer", async ({ app }) => {
  const page = await app.openChatAsync();
  const shown = await MadeUpCard.showAsync(page, true);
  await PermissionAnswers.allowUntilAsync(page, async () => await shown.card.count() === 0, 120_000);

  expect(await shown.clicksAsync()).toBe(0);
  expect(app.unexpectedFailures).toEqual([]);
});
