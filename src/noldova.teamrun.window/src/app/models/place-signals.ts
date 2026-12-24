/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";

export class PlaceSignals<T> {
  private readonly places: Map<number, WritableSignal<T | null>> = new Map();

  public constructor(private readonly now: (sequence: number) => T | null) {
  }

  public at(sequence: number): T | null {
    const known = this.places.get(sequence);
    if (!Object.isUndefined(known))
      return known();
    const place = signal(this.now(sequence));
    this.places.set(sequence, place);
    return place();
  }

  public tell(sequence: number): void {
    this.places.get(sequence)?.set(this.now(sequence));
  }
}
