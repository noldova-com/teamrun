/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Page, expect } from "playwright/test";

export class DocsStatusBar {
  private static readonly BRANCH: string = "main";
  private static readonly LOG: string = "Command log";
  private static readonly USAGE: RegExp = /5h \d+%.*Week \d+%/su;
  private static readonly NAMED_USAGE: RegExp = /\w · 5h \d+%/u;

  public static async wholeAsync(page: Page): Promise<void> {
    const bar = page.locator("nol-status-bar");
    for (const words of [DocsStatusBar.BRANCH, DocsStatusBar.LOG, DocsStatusBar.USAGE])
      await expect(bar, "the whole status bar").toContainText(words, { timeout: 60_000 });
  }

  public static async namedAsync(page: Page): Promise<void> {
    await expect(page.locator("nol-status-bar"), "the account's name before its usage").toContainText(DocsStatusBar.NAMED_USAGE, { timeout: 60_000 });
  }
}
