/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChatSearchHit } from "@noldova/teamrun.protocol";
import { VirtualListAlign } from "@noldova/ui.components.angular";

import { Resources } from "../../src/resources";
import { HistoryView } from "./history-view.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class RevealTrip {
  private readonly view: HistoryView;

  public constructor(view: HistoryView) {
    this.view = view;
  }

  public async awayAsync(): Promise<void> {
    this.view.list().reveal(4_920, VirtualListAlign.Start);
    await Wait.until(() => expect(this.view.rowOf(5_000)).toBeUndefined(), { timeout: HistoryView.revealLimit });
    expect(this.view.rowOf(4_920)).toBeDefined();
    expect(this.view.element().querySelectorAll("nol-teamrun-question-card")).toHaveLength(0);
  }

  public async farAwayAsync(sequence: number): Promise<void> {
    this.view.list().reveal(4_000, VirtualListAlign.Start);
    await Wait.until(() => expect(this.view.rowOf(4_000)).toBeDefined(), { timeout: HistoryView.revealLimit });
    await Wait.until(() => expect([this.view.store().messageIndex().some(t => t.id === `m${sequence}`), this.view.rowOf(sequence)]).toEqual([false, undefined]),
      { timeout: HistoryView.revealLimit });
  }

  public async findAsync(): Promise<void> {
    await this.view.store().showMessage(new ChatSearchHit("c1", "p1", "First", "m4000", "Message 4000", SampleData.timestamp, 4_000));
    await Wait.until(() => expect(Math.abs((this.view.offsetOf(4_000) ?? Number.NaN) - Resources.jumpMarkRoom)).toBeLessThan(1),
      { timeout: HistoryView.revealLimit });
    await this.view.settleAsync();
    expect(this.view.flashing()).toHaveLength(1);
  }
}
