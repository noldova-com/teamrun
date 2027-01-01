/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator, Page } from "playwright/test";

export class MadeUpCard {
  private static readonly CLICKS: string = "clicks";

  public readonly card: Locator;
  private readonly page: Page;

  private constructor(page: Page) {
    this.page = page;
    this.card = page.locator("nol-permission-card");
  }

  public static async showAsync(page: Page, leavesUnderPointer: boolean): Promise<MadeUpCard> {
    await page.evaluate(({ clicks, leaves }) => {
      const card = document.createElement("nol-permission-card");
      card.style.cssText = "position: fixed; top: 0; left: 0; z-index: 10000";
      const allow = document.createElement("button");
      allow.textContent = "Allow once";
      allow.addEventListener("click", () => {
        document.body.dataset[clicks] = String(Number(document.body.dataset[clicks] ?? "0") + 1);
        allow.disabled = true;
      });
      if (leaves)
        allow.addEventListener("mouseenter", () => card.remove());
      card.append(allow);
      document.body.append(card);
    }, { clicks: MadeUpCard.CLICKS, leaves: leavesUnderPointer });
    return new MadeUpCard(page);
  }

  public async removeAsync(): Promise<void> {
    await this.card.evaluate(t => t.remove());
  }

  public async clicksAsync(): Promise<number> {
    return await this.page.evaluate(clicks => Number(document.body.dataset[clicks] ?? "0"), MadeUpCard.CLICKS);
  }
}
