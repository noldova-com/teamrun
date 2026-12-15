/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnResult } from "@noldova/teamrun.core";

import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class RestartAnswer {
  public readonly result: TurnResult;
  public readonly listener: RecordingTurnListener;
  public readonly interrupts: number;

  public constructor(result: TurnResult, listener: RecordingTurnListener, interrupts: number) {
    this.result = result;
    this.listener = listener;
    this.interrupts = interrupts;
  }
}
