/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnResult } from "@noldova/teamrun.core";

import type { FakeClaudeQuery } from "./fake-claude-query.fixture.js";
import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class HeldAnswer {
  public readonly result: TurnResult;
  public readonly first: RecordingTurnListener;
  public readonly second: RecordingTurnListener;
  public readonly query: FakeClaudeQuery;
  public readonly interrupts: number;
  public readonly wasPending: boolean;

  public constructor(result: TurnResult, first: RecordingTurnListener, second: RecordingTurnListener, query: FakeClaudeQuery,
    interrupts: number, wasPending: boolean) {
    this.result = result;
    this.first = first;
    this.second = second;
    this.query = query;
    this.interrupts = interrupts;
    this.wasPending = wasPending;
  }
}
