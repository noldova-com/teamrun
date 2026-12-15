/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Locator } from "playwright/test";

import { CodexDouble } from "./codex-double.ts";

export class PageEditReply {
  private static readonly EDITED: string = "Edited a page · v1 to v2";
  private static readonly STEPS: readonly string[] = ["Listed the chat's pages · 1 page", `Read a page · ${CodexDouble.PAGE_TITLE}, v1`, PageEditReply.EDITED];
  private readonly reply: Locator;

  public constructor(reply: Locator) {
    this.reply = reply;
  }

  public async openStepsAsync(): Promise<void> {
    for (const toggle of await this.reply.locator(".run-toggle").all())
      await toggle.click();
  }

  public async expectRunningAsync(): Promise<void> {
    await expect(this.reply.locator(".activity-step-title")).toHaveText(PageEditReply.EDITED, { timeout: 60_000 });
    await this.expectStepsAsync();
  }

  public async expectEndedAsync(): Promise<void> {
    await expect(this.reply.getByRole("button", { name: "Show stats", exact: true, includeHidden: true })).toBeAttached({ timeout: 60_000 });
    await this.expectStepsAsync();
  }

  private async expectStepsAsync(): Promise<void> {
    for (const step of PageEditReply.STEPS)
      await expect(this.reply.locator(".nol-tool-call-title").and(this.reply.getByText(step, { exact: true }))).toBeVisible({ timeout: 60_000 });
  }
}
