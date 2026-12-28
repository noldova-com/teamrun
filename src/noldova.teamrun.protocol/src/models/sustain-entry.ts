/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { TeammateFallback } from "./teammate-fallback.js";

export class SustainEntry {
  public readonly entry: TeammateFallback;
  public readonly account: string;
  public readonly kind: string;
  public readonly isLeft: boolean;
  public readonly resetsAt: number;

  public constructor(entry: TeammateFallback, account: string, kind: string, isLeft: boolean, resetsAt: number) {
    this.entry = entry;
    this.account = account;
    this.kind = kind;
    this.isLeft = isLeft;
    this.resetsAt = resetsAt;
  }

  public isOn(account: string | null): boolean {
    return this.account === account || this.entry.providerId === account;
  }

  public static compareResets(a: SustainEntry, b: SustainEntry): number {
    return a.resetsAt === b.resetsAt ? 0 : a.resetsAt < b.resetsAt ? -1 : 1;
  }
}
