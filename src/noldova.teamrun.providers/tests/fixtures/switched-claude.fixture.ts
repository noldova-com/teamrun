/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { Wait } from "./wait.fixture.js";

export class SwitchedClaude {
  public readonly offers: string[] = [];
  private offer: ((mode: string) => Promise<boolean>) | null = null;
  private last: ((mode: string) => Promise<boolean>) | null = null;

  public constructor(listener: RecordingTurnListener) {
    listener.onModeSwitchable = switchTo => {
      this.offers.push(Object.isNull(switchTo) ? "none" : "open");
      this.offer = switchTo;
      this.last = switchTo ?? this.last;
    };
  }

  public offeredAsync(): Promise<void> {
    return Wait.until(() => !Object.isNull(this.offer), () => `The reply offers no mode change: ${this.offers.join()}`);
  }

  public chooseAsync(mode: string): Promise<boolean> {
    if (Object.isNull(this.last))
      throw new Error("The reply never offered a mode change.");
    return this.last(mode);
  }
}
