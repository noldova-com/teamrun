/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class BoxAboveWatch {
  private readonly heights: Map<Element, number> = new Map<Element, number>();
  private readonly sizes: ResizeObserver = new ResizeObserver(entries => this.measure(entries));
  private readonly composer: HTMLElement;
  private readonly history: HTMLElement;

  public constructor(composer: HTMLElement, history: HTMLElement) {
    this.composer = composer;
    this.history = history;
    composer.querySelectorAll(Resources.aboveMessageBoxSelector).forEach(t => this.sizes.observe(t));
  }

  public stop(): void {
    this.sizes.disconnect();
  }

  private measure(entries: readonly ResizeObserverEntry[]): void {
    for (const entry of entries)
      this.heights.set(entry.target, entry.borderBoxSize.reduce((sum, t) => sum + t.blockSize, 0));
    const height = [...this.heights.values()].reduce((sum, t) => sum + t, 0);
    if (height === 0 || !Object.isNull(this.composer.querySelector(Resources.waitingListSelector)))
      this.history.style.setProperty(Resources.aboveMessageBoxProperty, `${height}px`);
    else
      this.history.style.removeProperty(Resources.aboveMessageBoxProperty);
  }
}
