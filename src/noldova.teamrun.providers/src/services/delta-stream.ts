/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { type ITurnListener, TurnDetail } from "@noldova/teamrun.core";
import type { DetailKind } from "@noldova/teamrun.protocol";

import type { IStreamHold } from "../interfaces/i-stream-hold.js";
import { Resources } from "../resources.js";

export class DeltaStream {
  private readonly listener: ITurnListener;
  private readonly interval: number;
  private readonly hold: IStreamHold | null;
  private readonly items: Map<string, TurnDetail> = new Map();
  private readonly reported: WeakMap<TurnDetail, string> = new WeakMap();
  private readonly pending: Map<string, TurnDetail> = new Map();
  private timer: NodeJS.Timeout | null = null;
  private work: Promise<void> = Promise.resolve();
  private failure: { readonly error: unknown } | null = null;

  public constructor(listener: ITurnListener, interval: number, hold: IStreamHold | null = null) {
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(interval, Resources.streamIntervalParameterName);

    this.listener = listener;
    this.interval = interval;
    this.hold = hold;
  }

  public get isPending(): boolean {
    return this.pending.size > 0;
  }

  public append(id: string, kind: DetailKind, delta: string): void {
    const text = (this.items.get(id)?.text ?? String.empty) + delta;
    const detail = new TurnDetail(kind, text, null, id);
    this.items.set(id, detail);
    this.pending.set(id, detail);
    if (Object.isNull(this.timer))
      this.timer = setTimeout(() => this.schedule(), this.interval);
  }

  public async flushAsync(final: boolean = false): Promise<void> {
    this.schedule(final);
    await this.work;
    const failure = this.failure;
    this.failure = null;
    if (!Object.isNull(failure))
      throw failure.error;
  }

  private schedule(final: boolean = false): void {
    if (!Object.isNull(this.timer)) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const details = [...(final ? this.items : this.pending).values()].filter(t => !String.isNullOrWhitespace(t.text));
    this.pending.clear();
    if (final)
      this.items.clear();
    this.work = this.work.then(() => this.reportAsync(details, final)).catch((error: unknown) => {
      this.failure ??= { error };
    });
  }

  private async reportAsync(details: readonly TurnDetail[], final: boolean): Promise<void> {
    for (const detail of details) {
      const text = Object.isNull(this.hold) ? detail.text : this.hold.holdBack(detail.text, final);
      if (!String.isNullOrWhitespace(text) && this.reported.get(detail) !== text) {
        await this.listener.onDetailAsync(text === detail.text ? detail : new TurnDetail(detail.kind, text, detail.payload, detail.providerItemId,
          detail.parentItemId, detail.typed));
        this.reported.set(detail, text);
      }
    }
  }

  public forget(id: string): void {
    this.items.delete(id);
    this.pending.delete(id);
  }
}
