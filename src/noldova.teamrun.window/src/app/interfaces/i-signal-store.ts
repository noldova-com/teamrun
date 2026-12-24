/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

export interface ISignalStore<TKey, TValue> {
  get(key: TKey): Signal<TValue> | undefined;
  set(key: TKey, value: Signal<TValue>): unknown;
}
