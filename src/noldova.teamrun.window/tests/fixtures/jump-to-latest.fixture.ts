/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ReadingPosition } from "../../src/app/models/reading-position";
import type { HistoryView } from "./history-view.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class JumpToLatest {
  private readonly view: HistoryView;

  public constructor(view: HistoryView) {
    this.view = view;
  }

  public jumpButton(): HTMLElement | null {
    return this.view.element().querySelector<HTMLElement>(".nol-virtual-list-jump-shown");
  }

  public expectAtEnd(): void {
    const view = Required.of(this.view.viewport());
    expect(Math.abs((this.view.rowOf(4_999)?.getBoundingClientRect().bottom ?? Number.NaN) - view.getBoundingClientRect().bottom)).toBeLessThan(1);
    expect(view.scrollHeight - view.scrollTop - view.clientHeight).toBeLessThanOrEqual(1);
  }

  public async openFarUpAsync(): Promise<void> {
    this.view.store().rememberPosition("c1", new ReadingPosition("m2500", 2_500, 0));
    await this.view.openAsync("c1");
    await Wait.until(() => this.view.expectAtTop(2_500));
    await this.view.settleAsync();
    expect(this.view.store().history()?.holdsNewest()).toBe(false);
  }

  public async openAboveEndAsync(): Promise<void> {
    await this.view.openAsync("c1");
    await Wait.until(() => expect(this.view.rowOf(4_999)).toBeDefined());
    await this.view.settleAsync();
    const view = Required.of(this.view.viewport());
    view.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    view.scrollTop -= 3_000;
    view.dispatchEvent(new Event("scroll"));
    await this.view.settleAsync();
    expect(this.view.store().history()?.holdsNewest()).toBe(true);
  }
}
