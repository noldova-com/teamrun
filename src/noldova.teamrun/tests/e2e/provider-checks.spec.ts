/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { HeldAnswer } from "./fixtures/held-answer.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

test("a provider found on the computer shows with Add before its sign-in is checked, and Continue waits for the added provider's own check", async ({ app }) => {
  const search = await HeldAnswer.startAsync();
  const account = await HeldAnswer.startAsync();
  try {
    const page = await app.startAsync({ [CodexDouble.STATUS_HOLD_VARIABLE]: search.address, [CodexDouble.ACCOUNT_HOLD_VARIABLE]: account.address });
    const providers = page.locator("nol-teamrun-providers-view");
    const found = providers.getByRole("button", { name: /^Add (?![Pp]rovider$)/ });
    await expect.poll(() => search.isHeld, TeamRunApp.pollOf(120_000)).toBe(true);
    await expect(found).toBeEnabled();
    await expect(providers.locator(".nol-teamrun-searched")).toHaveCount(0);
    search.release();
    await TeamRunApp.untilSearchedAsync(providers);

    await found.click();
    await expect.poll(() => account.isHeld, TeamRunApp.pollOf(120_000)).toBe(true);
    await expect(found).toBeHidden();
    await expect(providers.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
    account.release();
    await TeamRunApp.continueAsync(providers);

    await expect(providers.getByRole("form", { name: "Your first teammate" })).toBeVisible();
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await search.closeAsync();
    await account.closeAsync();
  }
});
