/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator, Page } from "playwright/test";

export class OpenedTerminal {
  public readonly page: Page;
  public readonly shell: number;
  public readonly tab: Locator;

  public constructor(page: Page, shell: number, tab: Locator) {
    this.page = page;
    this.shell = shell;
    this.tab = tab;
  }
}
