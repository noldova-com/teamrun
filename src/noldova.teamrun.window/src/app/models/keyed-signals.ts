/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";

import "@noldova/context.core";

import type { ISignalStore } from "../interfaces/i-signal-store";

export class KeyedSignals<TKey, TValue> {
  private readonly work: (key: TKey) => TValue;
  private readonly signals: ISignalStore<TKey, TValue>;
  private readonly equal: (a: TValue, b: TValue) => boolean;

  public constructor(work: (key: TKey) => TValue, signals: ISignalStore<TKey, TValue>, equal: (a: TValue, b: TValue) => boolean = Object.is) {
    this.work = work;
    this.signals = signals;
    this.equal = equal;
  }

  public of(key: TKey): TValue {
    const known = this.signals.get(key);
    if (!Object.isUndefined(known))
      return known();
    const value: Signal<TValue> = computed(() => this.work(key), { equal: this.equal });
    this.signals.set(key, value);
    return value();
  }

  public static areSame<T>(a: readonly T[], b: readonly T[]): boolean {
    return a.length === b.length && a.every((t, index) => t === b[index]);
  }
}
