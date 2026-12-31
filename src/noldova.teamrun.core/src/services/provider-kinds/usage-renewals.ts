/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { PlanUsage } from "@noldova/teamrun.protocol";

import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";

export class UsageRenewals implements Disposable {
  private readonly usages: () => readonly PlanUsage[];
  private readonly timer: ITimer;
  private readonly running: Map<string, Promise<boolean>> = new Map();
  private readonly askedAt: Map<string, number> = new Map();
  private readonly due: Map<string, AbortController> = new Map();
  private read: ((kind: string, providerId: string | null) => Promise<PlanUsage | null>) | null = null;

  public constructor(usages: () => readonly PlanUsage[], timer: ITimer) {
    this.usages = usages;
    this.timer = timer;
  }

  public readWith(read: (kind: string, providerId: string | null) => Promise<PlanUsage | null>): void {
    this.read = read;
  }

  public async renewAsync(providerIds: readonly string[]): Promise<boolean> {
    if (Object.isNull(this.read))
      return false;
    const passed = this.usages().filter(t => !Object.isNull(t.providerId) && providerIds.includes(t.providerId) && this.isPassed(t));
    const asked = new Map(passed.map(t => [UsageRenewals.keyOf(t.kind, t.providerId), t]));
    const reads = [...asked].filter(([key]) => this.isWorthWaiting(key)).map(([, t]) => this.readAsync(t.kind, t.providerId));
    if (reads.length === 0)
      return false;
    const limit = new AbortController();
    try {
      await Promise.race([Promise.all(reads), this.timer.delayAsync(Resources.passedResetReadWait, limit.signal)]);
    }
    finally {
      limit.abort();
    }
    return true;
  }

  public watch(kind: string, providerId: string | null): void {
    if (Object.isNull(this.read))
      return;
    const key = UsageRenewals.keyOf(kind, providerId);
    this.due.get(key)?.abort();
    const reset = new AbortController();
    this.due.set(key, reset);
    void this.repeatAsync(key, kind, providerId, reset.signal).catch(() => undefined);
  }

  public [Symbol.dispose](): void {
    for (const reset of this.due.values())
      reset.abort();
    this.due.clear();
  }

  private async repeatAsync(key: string, kind: string, providerId: string | null, signal: AbortSignal): Promise<void> {
    for (const wait of Resources.passedResetReadWaits) {
      await this.timer.delayAsync(wait, signal);
      const isRead = await this.readAsync(kind, providerId);
      signal.throwIfAborted();
      if (isRead && !this.usages().some(t => t.kind === kind && t.providerId === providerId && t.hasPassedReset(this.timer.now())))
        break;
    }
    this.due.delete(key);
  }

  private isPassed(usage: PlanUsage): boolean {
    return this.due.has(UsageRenewals.keyOf(usage.kind, usage.providerId)) || usage.hasPassedReset(this.timer.now());
  }

  private isWorthWaiting(key: string): boolean {
    const age = this.timer.now() - (this.askedAt.get(key) ?? Number.NEGATIVE_INFINITY);
    return this.running.has(key) ? age < Resources.passedResetReadWait : age >= Resources.passedResetReadInterval;
  }

  private readAsync(kind: string, providerId: string | null): Promise<boolean> {
    const key = UsageRenewals.keyOf(kind, providerId);
    const running = this.running.get(key);
    if (!Object.isUndefined(running))
      return running;
    this.askedAt.set(key, this.timer.now());
    const read = this.askAsync(kind, providerId).finally(() => this.running.delete(key));
    this.running.set(key, read);
    return read;
  }

  private async askAsync(kind: string, providerId: string | null): Promise<boolean> {
    try {
      return !Object.isNull(await this.read?.(kind, providerId) ?? null);
    }
    catch {
      return false;
    }
  }

  private static keyOf(kind: string, providerId: string | null): string {
    return JSON.stringify([kind, providerId]);
  }
}
