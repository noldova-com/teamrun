/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HeldTimer, StepPace } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { SettableHeldTime } from "../fixtures/settable-held-time.fixture.js";

@TestClass
export class HeldTimerTests {
  private readonly manual: ManualTimer = new ManualTimer();
  private readonly held: SettableHeldTime = new SettableHeldTime();
  private readonly timer: HeldTimer = new HeldTimer(this.held, this.manual);
  private ended: number = 0;

  @TestMethod
  public async waitsAsMuchLongerAsTheRuntimeWasHeldMeanwhile(): Promise<void> {
    this.held.heldTime = 5_000;
    const waiting = this.waitAsync(1_000);
    const ended = [await this.passAsync(1_000, 900), await this.passAsync(900, 100), await this.passAsync(99, 0), await this.passAsync(1, 0)];
    await waiting;

    Assert.areEqual("0,0,0,1", ended.join());
    Assert.areEqual(this.manual.now(), this.timer.now());
  }

  @TestMethod
  public async waitsNoLongerThanAskedWhileNothingHeldTheRuntimeAndEndsWithItsSignal(): Promise<void> {
    const stopping = new AbortController();
    const stopped = this.timer.delayAsync(1_000, stopping.signal).then(() => "waited", () => "stopped");
    const waiting = this.waitAsync(1_000);

    stopping.abort();
    this.manual.advance(1_000);
    await waiting;

    Assert.areEqual("stopped", await stopped);
    Assert.areEqual(1, this.ended);
  }

  private async waitAsync(milliseconds: number): Promise<void> {
    await this.timer.delayAsync(milliseconds, new AbortController().signal);
    this.ended++;
  }

  private async passAsync(milliseconds: number, held: number): Promise<number> {
    this.held.heldTime += held;
    this.manual.advance(milliseconds);
    await StepPace.yieldAsync();
    await StepPace.yieldAsync();
    return this.ended;
  }
}
