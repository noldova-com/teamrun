/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../src/resources";
import { HistoryView } from "./history-view.fixture";

export class RowFrames {
  private static readonly texts: string = "p, .sent-line, .work-text";
  private isWatching: boolean = true;
  private readonly watching: Promise<void>;

  public count: number = 0;
  public readonly faults: Set<string> = new Set();

  public constructor(private readonly viewport: HTMLElement) {
    this.watching = this.watchAsync();
  }

  public async stopAsync(): Promise<void> {
    this.isWatching = false;
    await this.watching;
  }

  public static faultsIn(viewport: HTMLElement): readonly string[] {
    const rows = [...viewport.querySelectorAll<HTMLElement>(Resources.listRowSelector)].filter(t => t.getBoundingClientRect().height > 0)
      .sort((a, b) => Number(RowFrames.indexOf(a)) - Number(RowFrames.indexOf(b)));
    return rows.flatMap((row, index) => {
      const { bottom } = row.getBoundingClientRect();
      const next = rows[index + 1]?.getBoundingClientRect().top ?? bottom;
      const past = [...row.querySelectorAll(RowFrames.texts)].filter(t => t.getBoundingClientRect().height > 0 && RowFrames.lettersEndOf(t) > bottom + 0.5);
      return [...next < bottom - 0.5 ? [`row ${RowFrames.indexOf(row)} is under the next one`] : [], ...past.map(t => `row ${RowFrames.indexOf(row)} ends above its ${t.className}`)];
    });
  }

  private static lettersEndOf(text: Element): number {
    const { top, bottom } = text.getBoundingClientRect();
    return text.matches("p") ? bottom : (top + bottom) / 2 + 0.727 * Number.parseFloat(getComputedStyle(text).fontSize) / 2;
  }

  private static indexOf(row: HTMLElement): string {
    return String(row.getAttribute(Resources.listRowAttribute));
  }

  private async watchAsync(): Promise<void> {
    while (this.isWatching) {
      await HistoryView.renderedFrameAsync();
      this.count++;
      RowFrames.faultsIn(this.viewport).forEach(t => this.faults.add(t));
    }
  }
}
