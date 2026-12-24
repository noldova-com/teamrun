/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class MixedRows {
  private readonly ids: readonly string[];
  private readonly parentOf: (id: string) => string;

  public constructor(ids: readonly string[], parentOf: (id: string) => string) {
    this.ids = ids;
    this.parentOf = parentOf;
  }

  public arrange(order: readonly string[]): readonly string[] {
    const placed = order.filter(t => this.ids.includes(t));
    for (const [index, id] of this.ids.entries())
      if (!placed.includes(id))
        placed.splice(index === 0 ? 0 : placed.indexOf(String(this.ids[index - 1])) + 1, 0, id);
    const left = [...this.ids];
    return placed.flatMap(t => left.splice(left.findIndex(u => this.parentOf(u) === this.parentOf(t)), 1));
  }

  public siblingIndexOf(id: string): number {
    return this.ids.filter(t => this.parentOf(t) === this.parentOf(id)).indexOf(id);
  }
}
