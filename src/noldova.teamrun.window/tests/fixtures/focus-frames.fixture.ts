/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryView } from "./history-view.fixture";

export class FocusFrames {
  private isWatching: boolean = true;
  private readonly watching: Promise<void>;

  public readonly seen: string[] = [];

  public constructor(private readonly nameOf: (focused: Element | null) => string) {
    this.watching = this.watchAsync();
  }

  public async stopAsync(): Promise<void> {
    this.isWatching = false;
    await this.watching;
  }

  private async watchAsync(): Promise<void> {
    while (this.isWatching) {
      await HistoryView.renderedFrameAsync();
      this.seen.push(this.nameOf(document.activeElement));
    }
  }
}
