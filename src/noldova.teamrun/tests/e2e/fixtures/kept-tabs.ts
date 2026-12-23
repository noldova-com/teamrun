/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator, type Page } from "playwright/test";

export class KeptTabs {
  private static readonly PREVIEW: RegExp = /^Preview\b/u;
  private static readonly PRESS_GAP: number = 60;

  private readonly page: Page;
  private readonly organizations: Locator;

  public constructor(page: Page) {
    this.page = page;
    this.organizations = page.getByRole("tree", { name: "Organizations", exact: true });
  }

  public teammateOf(name: string): Locator {
    return this.organizations.locator(".nol-teamrun-teammate-name", { hasText: name }).first();
  }

  public tabOf(name: string): Locator {
    return this.page.getByRole("tab", { name: new RegExp(`^${name}(,|$)`, "u"), includeHidden: true });
  }

  public async unfoldAsync(name: string): Promise<void> {
    const closed = this.organizations.locator("[role='treeitem'][aria-expanded='false'] .nol-teamrun-twistie").first();
    await expect(async () => {
      if (await closed.isVisible())
        await closed.click({ timeout: 1_000 });
      await expect(this.teammateOf(name)).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 60_000 });
  }

  public async doubleClickAsync(row: Locator): Promise<void> {
    await row.dblclick({ delay: KeptTabs.PRESS_GAP });
  }

  public async expectPreviewAsync(name: string): Promise<void> {
    await expect(this.tabOf(name)).toBeVisible({ timeout: 60_000 });
    await expect(this.tabOf(name)).toHaveAccessibleDescription(KeptTabs.PREVIEW);
  }

  public async expectKeptAsync(name: string): Promise<void> {
    await expect(this.tabOf(name)).toBeVisible({ timeout: 60_000 });
    await expect(this.tabOf(name)).not.toHaveAccessibleDescription(KeptTabs.PREVIEW);
  }
}
