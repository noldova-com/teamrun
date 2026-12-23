/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IProviderAdapter, TurnRequest, TurnResult } from "@noldova/teamrun.core";
import type { ManualTimer } from "@noldova/teamrun.core/testing";

import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { Wait } from "./wait.fixture.js";

export class IdleKeptTurn {
  public static async runAsync(adapter: IProviderAdapter, request: TurnRequest, listener: RecordingTurnListener, idleTimer: ManualTimer): Promise<TurnResult> {
    const begun = idleTimer.begun;
    const result = await adapter.runTurn(request, listener, new AbortController().signal);
    await Wait.reachAsync(() => idleTimer.begun > begun, "The session was not kept for the idle limit.");
    return result;
  }
}
