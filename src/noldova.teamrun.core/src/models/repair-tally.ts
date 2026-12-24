/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ValueReturn } from "../enums/value-return.js";
import { Resources } from "../resources.js";

export class RepairTally {
  private readonly seen: Set<string> = new Set();
  private readonly lostByKind: Map<string, string[]> = new Map();
  private back: number = 0;

  public get backCount(): number {
    return this.back;
  }

  public get lost(): ReadonlyMap<string, readonly string[]> {
    return this.lostByKind;
  }

  public get isEmpty(): boolean {
    return this.back + this.seen.size === 0;
  }

  public add(result: ValueReturn, name: string, kind: string, messageId: string): void {
    if (result === ValueReturn.Back)
      this.back++;
    if (result === ValueReturn.Lost && !this.seen.has(name)) {
      const words = Resources.formatLostValueKind(kind);
      this.lostByKind.set(words, [...this.lostByKind.get(words) ?? [], messageId]);
      this.seen.add(name);
    }
  }
}
