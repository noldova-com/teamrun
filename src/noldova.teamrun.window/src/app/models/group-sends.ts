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

export class GroupSends {
  private earlier: Promise<unknown> = Promise.resolve();
  private stops: number = 0;
  private pending: number = 0;
  private panels: number = 0;

  public readonly sending: WritableSignal<boolean> = signal(false);
  public readonly delivering: WritableSignal<string | null> = signal(null);
  public readonly stopAsked: WritableSignal<boolean> = signal(false);
  public readonly sentTo: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly skipped: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly queued: Map<string, WaitingMessage> = new Map();

  public enter(): void {
    if (this.panels === 0 && this.pending === 0)
      this.clear();
    this.panels++;
  }

  public leave(): void {
    this.panels--;
  }

  public next(send: () => Promise<boolean>, ready: Promise<unknown> | null = null): Promise<boolean> {
    const stops = this.stops;
    this.pending++;
    const start = Object.isNull(ready) ? this.earlier : this.earlier.then(() => ready);
    const sending = start.then(() => this.stops === stops && send());
    this.earlier = Promise.allSettled([sending]).then(() => this.pending--);
    return sending;
  }

  public clear(): void {
    this.stopAsked.set(false);
    this.sentTo.set(new Set());
    this.skipped.set(new Set());
    this.queued.clear();
  }

  public askStop(): void {
    this.stops++;
    this.stopAsked.set(true);
  }
}
