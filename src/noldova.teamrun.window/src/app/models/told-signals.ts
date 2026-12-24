/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";

export class ToldSignals<TKey, TValue> {
  private readonly now: (key: TKey) => TValue;
  private readonly equal: (a: TValue, b: TValue) => boolean;
  private readonly signals: Map<TKey, WritableSignal<TValue>> = new Map();

  public constructor(now: (key: TKey) => TValue, equal: (a: TValue, b: TValue) => boolean = Object.is) {
    this.now = now;
    this.equal = equal;
  }

  public of(key: TKey): TValue {
    const known = this.signals.get(key);
    if (!Object.isUndefined(known))
      return known();
    const value = signal(this.now(key), { equal: this.equal });
    this.signals.set(key, value);
    return value();
  }

  public tell(key: TKey): void {
    this.signals.get(key)?.set(this.now(key));
  }
}
