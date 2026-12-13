/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type Signal, signal, type WritableSignal } from "@angular/core";

import type { SourceLabel } from "./source-label";

export class SourceColumns {
  private readonly shown: WritableSignal<readonly SourceLabel[]> = signal([]);

  public readonly labels: Signal<readonly SourceLabel[]> = this.shown.asReadonly();

  public add(label: SourceLabel): void {
    if (!this.shown().some(t => t.equals(label)))
      this.shown.update(t => [...t, label]);
  }
}
