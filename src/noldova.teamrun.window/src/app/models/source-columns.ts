/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { computed, type Signal, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import type { SourceLabel } from "./source-label";

export class SourceColumns {
  private readonly shown: WritableSignal<ReadonlyMap<string, SourceLabel>> = signal(new Map());

  public readonly labels: Signal<readonly SourceLabel[]> = computed(() => [...this.shown().values()]
    .filter((t, index, all) => all.findIndex(u => u.equals(t)) === index), {
    equal: (a, b) => a.length === b.length && a.every((t, index) => b[index]?.equals(t) === true)
  });

  public set(line: string, label: SourceLabel): void {
    if (this.shown().get(line)?.equals(label) !== true)
      this.shown.update(t => new Map(t).set(line, label));
  }
}
