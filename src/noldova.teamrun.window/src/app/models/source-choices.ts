/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { ReplyExpansion } from "./reply-expansion";

export class SourceChoices {
  private readonly requests: Map<string, string> = new Map();
  private readonly expansions: Map<string, ReplyExpansion> = new Map();

  public readonly lines: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  public readonly replies: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly names: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly runs: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  public readonly entries: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly answered: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly waiting: WritableSignal<ReadonlySet<string>> = signal(new Set());

  public requestOf(lineId: string): string | null {
    return this.requests.get(lineId) ?? null;
  }

  public chooseRequest(lineId: string, approvalId: string | null): void {
    if (Object.isNull(approvalId))
      this.requests.delete(lineId);
    else
      this.requests.set(lineId, approvalId);
  }

  public dropRequest(approvalId: string): void {
    for (const [lineId, openId] of this.requests)
      if (openId === approvalId)
        this.requests.delete(lineId);
  }

  public expansionFor(key: string): ReplyExpansion {
    const known = this.expansions.get(key);
    if (!Object.isUndefined(known))
      return known;
    const expansion = new ReplyExpansion();
    this.expansions.set(key, expansion);
    return expansion;
  }

  public opens(messageId: string): boolean {
    const opened = [...this.expansions].filter(([, expansion]) => expansion.hasChanges).map(([key]) => key);
    return [...this.entries(), ...opened].some(t => t.startsWith(`${messageId}:`));
  }

  public static lineKeyOf(messageId: string, index: number): string {
    return `${messageId}:${index}`;
  }
}
