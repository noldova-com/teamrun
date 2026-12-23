/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ITurnListener, TurnOutcome, type TurnRequest, TurnResult, TurnStart } from "@noldova/teamrun.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";

import { ReportingAdapter } from "./reporting-adapter.fixture.js";

export class HeldTurnAdapter extends ReportingAdapter {
  private next: PromiseWithResolvers<ITurnListener> = Promise.withResolvers<ITurnListener>();

  public turns: number = 0;

  public nextTurnAsync(): Promise<ITurnListener> {
    return this.next.promise;
  }

  public override async runTurn(_request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    this.turns += 1;
    const session = `held-${this.turns}`;
    const aborted = new Promise<void>(resolve => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
    await listener.onStartedAsync(new TurnStart(session, false));
    const started = this.next;
    this.next = Promise.withResolvers<ITurnListener>();
    started.resolve(listener);
    await aborted;
    return new TurnResult(TurnOutcome.Interrupted, session, new ObservedSettings(null, null, null, null), null);
  }
}
