/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator, type Page } from "playwright/test";

import { DocsTeam } from "./docs-team.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class CheckedCart {
  private static readonly CHAT: string = "Cart";
  private static readonly FAULT: string = "An empty cart shows no total.";
  private static readonly CONFIRMING: string = "For a fault that is still there";

  public static answerOf(request: string): string {
    return `\`\`\`json\n${JSON.stringify({
      what: "The cart's total follows its items.",
      why: "The old total stayed the same.",
      faults: request.includes(CheckedCart.CONFIRMING) ? [] : [{ file: "cart.js", line: 1, fault: CheckedCart.FAULT }],
      unsure: []
    })}\n\`\`\``;
  }

  public static async addServerAsync(page: Page, address: string): Promise<void> {
    const providers = page.locator("nol-teamrun-providers-view");
    await DocsTeam.runCommandAsync(page, "Manage providers");
    await providers.getByRole("button", { name: "Add provider", exact: true }).click({ timeout: 60_000 });
    await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='local']").click();
    await expect(providers.locator(".nol-teamrun-add-name")).toBeFocused();
    await providers.getByRole("textbox", { name: "Server address", exact: true }).fill(address);
    const save = providers.locator(".nol-teamrun-add-save");
    await expect(save).toBeEnabled({ timeout: 60_000 });
    await save.click();
    await expect(save).toBeHidden({ timeout: 60_000 });
  }

  public static async openAsync(app: TeamRunApp, page: Page, folder: string): Promise<Locator> {
    const projectId = /"id":"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "open-folder", folder, "--json"]))?.[1];
    app.run(["teamrun", "new-chat", String(projectId), "--title", CheckedCart.CHAT, "--json"]);
    return DocsTeam.openAsync(page, CheckedCart.CHAT);
  }
}
