/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IProviderAdapter, type TurnRequest, type TurnResult, TurnSteer } from "@noldova/teamrun.core";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { Wait } from "./wait.fixture.js";

export class SteerableTurn {
  public readonly listener: RecordingTurnListener;
  private readonly running: Promise<TurnResult>;
  private readonly offers: readonly (((steer: TurnSteer) => Promise<boolean>) | null)[];

  public constructor(listener: RecordingTurnListener, running: Promise<TurnResult>, offers: readonly (((steer: TurnSteer) => Promise<boolean>) | null)[]) {
    this.listener = listener;
    this.running = running;
    this.offers = offers;
  }

  public static async startAsync(adapter: IProviderAdapter, request: TurnRequest): Promise<SteerableTurn> {
    const listener = new RecordingTurnListener();
    const offers: (((steer: TurnSteer) => Promise<boolean>) | null)[] = [];
    listener.onSteerable = t => offers.push(t);
    const running = adapter.runTurn(request, listener, new AbortController().signal);
    await Wait.untilOrSettled(() => offers.length === 1, running);
    return new SteerableTurn(listener, running, offers);
  }

  public async finishAsync(): Promise<TurnResult> {
    const offer = this.offers[0];
    if (Object.isNullOrUndefined(offer))
      throw new Error("The turn offered no steer, so it could not be finished.");
    await offer(new TurnSteer("Done", []));
    return await this.running;
  }
}
