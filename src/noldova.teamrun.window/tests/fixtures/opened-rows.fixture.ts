/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { OpenedRow } from "./opened-row.fixture";
import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class OpenedRows {
  private static readonly toggles: string = "nol-teamrun-history-message :is(button.run-toggle, button.call-row, .nol-tool-call-toggle)";
  private readonly feed: OtherChatsFeed;

  public constructor(feed: OtherChatsFeed) {
    this.feed = feed;
  }

  public async openAllAsync(): Promise<readonly OpenedRow[]> {
    const opened: OpenedRow[] = [];
    const seen = new Set<HTMLElement>();
    const next = (): HTMLElement | undefined => this.feed.all(OpenedRows.toggles).find(t => !seen.has(t) && t.getAttribute("aria-expanded") === "false");
    for (let row = next(); !Object.isUndefined(row); row = next()) {
      seen.add(row);
      opened.push(await this.openAsync(row));
    }
    return opened;
  }

  private async openAsync(row: HTMLElement): Promise<OpenedRow> {
    const title = Required.of(row.querySelector(".run-text, .call-title, .nol-tool-call-title")).textContent.trim();
    const closed = OpenedRows.bodyOf(row);
    row.click();
    await this.feed.view.settleAsync();
    await Wait.until(() => expect(OpenedRows.bodyOf(row)).not.toBe(String.empty)).catch(() => undefined);
    return new OpenedRow(title, closed === String.empty && row.getAttribute("aria-expanded") === "true", OpenedRows.bodyOf(row));
  }

  private static bodyOf(row: HTMLElement): string {
    const body = row.matches(".nol-tool-call-toggle") ? document.getElementById(Required.of(row.getAttribute("aria-controls")))
      : [...Required.of(row.parentElement).querySelectorAll<HTMLElement>(":scope > :is(nol-teamrun-activity-block, .call-body)")][0];
    return body?.checkVisibility() === true ? body.innerText.trim() : String.empty;
  }
}
