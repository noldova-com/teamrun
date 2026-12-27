/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import type { WaitingMessage } from "@noldova/teamrun.protocol";

import { PendingValue } from "./pending-value";

export class GroupSends {
  private earlier: Promise<unknown> = Promise.resolve();
  private stops: number = 0;
  private stop: PendingValue<null> = new PendingValue();
  private panels: number = 0;

  public readonly pending: WritableSignal<number> = signal(0);
  public readonly sending: WritableSignal<boolean> = signal(false);
  public readonly delivering: WritableSignal<string | null> = signal(null);
  public readonly stopAsked: WritableSignal<boolean> = signal(false);
  public readonly replies: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly skipped: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly queued: WritableSignal<readonly WaitingMessage[]> = signal([]);

  public get stopped(): Promise<null> {
    return this.stop.promise;
  }

  public get isPreparing(): boolean {
    return this.pending() > 0 && !this.sending();
  }

  public get lastStop(): number {
    return this.stops;
  }

  public enter(): void {
    if (this.panels === 0 && this.pending() === 0)
      this.clear();
    this.panels++;
  }

  public leave(): void {
    this.panels--;
  }

  public next(send: () => Promise<boolean>, ready: Promise<unknown> | null = null): Promise<boolean> {
    const stops = this.stops;
    const earlier = this.earlier;
    this.pending.update(t => t + 1);
    let isStarted = false;
    const start = Object.isNull(ready) ? earlier : earlier.then(() => ready);
    const started = start.then(() => {
      isStarted = this.stops === stops;
      return isStarted && send();
    });
    const sending = Promise.race([started, this.stopped.then(() => isStarted && started)]);
    this.earlier = Promise.allSettled([earlier, sending]).then(() => this.end());
    return sending;
  }

  public clear(): void {
    this.stopAsked.set(false);
    this.replies.set(new Set());
    this.skipped.set(new Set());
    this.queued.set([]);
  }

  public askStop(): void {
    this.stops++;
    this.stopAsked.set(true);
    this.stop.resolve(null);
    this.stop = new PendingValue();
  }

  public endStop(stop: number): void {
    if (stop === this.stops)
      this.stopAsked.set(false);
  }

  private end(): void {
    this.pending.update(t => t - 1);
    if (this.pending() === 0)
      this.stop = new PendingValue();
  }
}
