/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ITurnListener, TurnOutcome, type TurnRequest, TurnResult, TurnStart } from "@noldova/teamrun.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";

import { ReportingAdapter } from "./reporting-adapter.fixture.js";

export class LateEndingAdapter extends ReportingAdapter {
  private readonly ending: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public readonly started: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public readonly stopAsked: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public shutdowns: number = 0;

  public override async runTurn(_request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    signal.addEventListener("abort", () => this.stopAsked.resolve(), { once: true });
    await listener.onStartedAsync(new TurnStart("late", false));
    this.started.resolve();
    await this.ending.promise;
    return new TurnResult(TurnOutcome.Interrupted, "late", new ObservedSettings(null, null, null, null), null);
  }

  public endTurn(): void {
    this.ending.resolve();
  }

  public override shutdown(): Promise<void> {
    this.shutdowns++;
    this.endTurn();
    return Promise.resolve();
  }
}
