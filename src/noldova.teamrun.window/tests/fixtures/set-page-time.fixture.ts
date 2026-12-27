/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageTime } from "./page-time.fixture";

export class SetPageTime extends PageTime {
  private time: number = 0;
  private frames: (() => void)[] = [];
  private turns: (() => void)[] = [];

  public override now(): number {
    return this.time;
  }

  public override onFrame(run: () => void): void {
    this.frames.push(run);
  }

  public override onTurn(run: () => void): void {
    this.turns.push(run);
  }

  public override repeat(): () => void {
    return () => undefined;
  }

  public pass(milliseconds: number): void {
    this.time += milliseconds;
  }

  public draw(): void {
    for (const run of this.frames.splice(0))
      run();
  }

  public turn(): void {
    for (const run of this.turns.splice(0))
      run();
  }

  public drawTwice(): void {
    for (let frame = 0; frame < 2; frame++) {
      this.draw();
      this.turn();
    }
  }
}
