/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setTimeout as delay } from "node:timers/promises";

import type { Locator } from "playwright";

import { ProfileException } from "./profile.exception.ts";
import type { ProfiledApp } from "./profiled-app.ts";

export class OpeningTabs {
  private static readonly SELECTOR: string = "nol-tab[data-tab-key^='document/']";
  private static readonly LIMIT: number = 12;
  private static readonly PAUSE: number = 300;
  private static readonly SAVED: number = 1500;

  private readonly tabs: Locator;

  public constructor(app: ProfiledApp) {
    this.tabs = app.frame.locator(OpeningTabs.SELECTOR);
  }

  public async isAnyOpenAsync(): Promise<boolean> {
    return await this.tabs.count() > 0;
  }

  public async closeAsync(): Promise<void> {
    for (let index = 0; index < OpeningTabs.LIMIT && await this.isAnyOpenAsync(); index++) {
      await this.tabs.first().click({ button: "middle" });
      await delay(OpeningTabs.PAUSE);
    }
    if (await this.isAnyOpenAsync())
      throw new ProfileException("The chats' tabs didn't close, so the next start would open them again.");
    await delay(OpeningTabs.SAVED);
  }
}
