/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { HistoryView } from "./history-view.fixture";
import { ReplyEndSample } from "./reply-end-sample.fixture";

export class ReplyEndSamples {
  private readonly history: HistoryView;
  private readonly view: HTMLElement;
  private readonly samples: ReplyEndSample[] = [];
  private readonly sizes: ResizeObserver;
  private resized: number = 0;
  public shown: number = 0;

  public constructor(history: HistoryView, view: HTMLElement) {
    this.history = history;
    this.view = view;
    this.sizes = new ResizeObserver(() => {
      this.resized++;
      this.measure("a resize");
    });
    this.sizes.observe(this.row());
  }

  public get resizes(): number {
    return this.resized;
  }

  public row(): HTMLElement {
    const found = this.history.rowOf(5_000);
    if (Object.isUndefined(found))
      throw new Error("The history shows no row for the working reply.");

    return found;
  }

  public measure(moment: string): void {
    this.samples.push(new ReplyEndSample(this.view, this.row(), `${moment} at ${this.shown} characters`));
  }

  public stop(): void {
    this.sizes.disconnect();
  }

  public offEnd(): string[] {
    return this.samples.flatMap((t, index) => t.gap > 1
      ? [`sample ${index} of ${this.samples.length}, ${t.moment}: ${t.gap} px from the end, ${t.scrolls()}, reply and view heights ${t.heights()}`]
      : []);
  }

  public shrinks(): string[] {
    return this.samples.flatMap((t, index) => {
      const before = this.samples[index - 1];

      return !Object.isUndefined(before) && (t.height < before.height || t.viewHeight < before.viewHeight)
        ? [`sample ${index} of ${this.samples.length}: reply and view heights ${before.heights()} to ${t.heights()}`]
        : [];
    });
  }

  public slides(): string[] {
    return this.samples.flatMap((t, index) => {
      const before = this.samples[index - 1];

      return !Object.isUndefined(before) && t.top > before.top + 1
        ? [`sample ${index} of ${this.samples.length}: top ${before.top} to ${t.top}, reply and view heights ${before.heights()} to ${t.heights()}`]
        : [];
    });
  }
}
