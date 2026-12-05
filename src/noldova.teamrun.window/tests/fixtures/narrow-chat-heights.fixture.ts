/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class NarrowChatHeights {
  public readonly composerBottom: number;
  public readonly limit: number;
  public readonly chart: number;
  public readonly panel: number;
  public readonly yielding: number;
  public readonly scroll: number;

  public constructor(composerBottom: number, limit: number, chart: number, panel: number, yielding: number, scroll: number) {
    this.composerBottom = composerBottom;
    this.limit = limit;
    this.chart = chart;
    this.panel = panel;
    this.yielding = yielding;
    this.scroll = scroll;
  }

  public get isComposerInside(): boolean {
    return this.composerBottom <= this.limit + 0.5;
  }
}
