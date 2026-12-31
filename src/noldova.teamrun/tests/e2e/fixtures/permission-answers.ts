/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Page } from "playwright/test";

export class PermissionAnswers {
  private static readonly CARD: string = "nol-permission-card";
  private static readonly ALLOW_ONCE: string = "Allow once";
  private static readonly CLICK_TRY: number = 1_000;

  public static async allowUntilAsync(page: Page, isDoneAsync: () => Promise<boolean>, timeout: number): Promise<void> {
    const allow = page.locator(PermissionAnswers.CARD).getByRole("button", { name: PermissionAnswers.ALLOW_ONCE, exact: true, disabled: false }).first();
    await expect(async () => {
      if (await allow.isVisible())
        await allow.click({ timeout: PermissionAnswers.CLICK_TRY });
      expect(await isDoneAsync()).toBe(true);
    }).toPass({ timeout });
  }
}
