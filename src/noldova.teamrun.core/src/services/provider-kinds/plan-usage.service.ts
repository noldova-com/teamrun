/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Event, EventName, PlanUsage, PlanUsageParams, PlanWindow, type Provider, type UsageResets } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { AccountRefusal } from "../../models/account-refusal.js";
import { LimitStop } from "../../models/limit-stop.js";
import { LimitedAccount } from "../../models/limited-account.js";
import { UnsavedLimit } from "../../models/unsaved-limit.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";
import type { AccountLimits } from "../sustain/account-limits.js";
import { UsageRenewals } from "./usage-renewals.js";

export class PlanUsageService implements IPlanUsageService, Disposable {
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly log: ILog | null;
  private readonly usages: Map<string, PlanUsage> = new Map();
  private readonly planReads: Map<string, string> = new Map();
  private readonly resets: Map<string, AbortController> = new Map();
  private readonly stops: Map<string, LimitStop> = new Map();
  private readonly refusals: Map<string, AccountRefusal> = new Map();
  private readonly accounts: Map<string, number> = new Map();
  private readonly unsaved: Map<string, UnsavedLimit> = new Map();
  private readonly renewals: UsageRenewals;
  private limits: AccountLimits | null = null;
  private writes: Promise<void> = Promise.resolve();

  public constructor(events: IEventSink, timer: ITimer = new NodeTimer(), log: ILog | null = null) {
    this.events = events;
    this.timer = timer;
    this.log = log;
    this.renewals = new UsageRenewals(() => this.list(), timer);
  }

  public readWith(read: (kind: string, providerId: string | null) => Promise<PlanUsage | null>): void {
    this.renewals.readWith(read);
  }

  public renewAsync(providerIds: readonly string[]): Promise<boolean> {
    return this.renewals.renewAsync(providerIds);
  }

  public record(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan?: string | null,
    resets: UsageResets | null = null): PlanUsage {
    this.saveUnsaved();
    if (!Object.isUndefined(plan) && !Object.isNull(plan) && this.isOtherPlan(kind, providerId, plan, readAt))
      this.forgetUses(kind, providerId);
    const recorded = [...new Set(windows.map(t => t.pool))]
      .map(t => this.recordPool(kind, providerId, t, windows.filter(u => u.pool === t), readAt, plan, resets));
    return recorded[0] ?? this.recordPool(kind, providerId, null, windows, readAt, plan, resets);
  }

  public async forgetLimitAsync(providerId: string): Promise<void> {
    for (const [key, usage] of [...this.usages])
      if (usage.providerId === providerId && this.refusals.has(key))
        this.release(key, usage);
    this.write(providerId, null, null);
    await this.writes;
  }

  public forgetAccount(kind: string, providerId: string): void {
    this.forgetUses(kind, providerId);
  }

  public accountOf(providerId: string | null): number {
    return Object.isNull(providerId) ? 0 : this.accounts.get(providerId) ?? 0;
  }

  public stop(kind: string, providerId: string | null, pool: string | null, resetsAt: string | null): void {
    const now = this.timer.now();
    const seenAt = new Date(now).toISOString();
    const reset = Object.isNull(resetsAt) ? null : Date.parse(resetsAt);
    if (Object.isNull(pool)) {
      this.refuse(kind, providerId, seenAt, reset, now);
      return;
    }
    const held = this.stops.get(PlanUsageService.keyOf(kind, providerId, pool));
    const stop = Object.isUndefined(held) || held.isOver(now) ? LimitStop.at(seenAt, reset, now) : held.afterNotice(seenAt, reset, now);
    if (!Object.isNull(stop))
      this.hold(kind, providerId, pool, stop);
  }

  public async restoreAsync(limits: AccountLimits, providers: readonly Provider[]): Promise<void> {
    for (const [account, stop] of await limits.listStopsAsync()) {
      const provider = providers.find(t => t.id === account.providerId);
      if (Object.isUndefined(provider) || stop.isOver(this.timer.now()))
        await limits.forgetAsync(account);
      else if (Object.isNull(account.pool))
        this.holdRefusal(provider.kind, provider.id, new AccountRefusal(stop), stop);
      else
        this.hold(provider.kind, provider.id, account.pool, stop);
    }
    this.limits = limits;
  }

  public async whenKeptAsync(): Promise<void> {
    this.saveUnsaved();
    await this.writes;
  }

  public list(): readonly PlanUsage[] {
    for (const [key, stop] of [...this.stops])
      if (stop.isOver(this.timer.now()))
        this.reset(key, this.usages.get(key)!);
    for (const [key, usage] of [...this.usages])
      if (this.refusals.get(key)?.stop.isOver(this.timer.now()) === true)
        this.reset(key, usage);
    return [...this.usages.values()];
  }

  public [Symbol.dispose](): void {
    for (const reset of this.resets.values())
      reset.abort();
    this.resets.clear();
    this.renewals[Symbol.dispose]();
  }

  private recordPool(kind: string, providerId: string | null, pool: string | null, windows: readonly PlanWindow[], readAt: string,
    plan: string | null | undefined, resets: UsageResets | null): PlanUsage {
    const key = PlanUsageService.keyOf(kind, providerId, pool);
    const kept = this.usages.get(key);
    const latest = Object.isUndefined(kept) || kept.readAt <= readAt ? { windows, readAt } : kept;
    const planned = !Object.isUndefined(plan) && this.planReadOf(key) <= readAt;
    if (!Object.isUndefined(kept) && latest === kept && !planned)
      return kept;
    if (planned)
      this.planReads.set(key, readAt);
    const stop = this.stopAfterRead(key, providerId, latest.windows, latest.readAt);
    return this.show(key, new PlanUsage(kind, providerId, latest.windows, latest.readAt, (planned ? plan : kept?.plan) ?? null, false, null, pool,
      (planned ? resets : kept?.resets) ?? null), stop);
  }

  private stopAfterRead(key: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string): LimitStop | null {
    const now = this.timer.now();
    const refused = this.refusals.get(key);
    if (Object.isUndefined(refused)) {
      const held = this.stops.get(key);
      return Object.isUndefined(held) ? LimitStop.of(windows, readAt, now) : held.afterRead(windows, readAt, now);
    }
    const read = LimitStop.of(windows, readAt, now);
    const refusal = refused.afterRead(windows, readAt, now);
    this.rememberRefusal(key, providerId, refusal);
    return Object.isNull(refusal) ? read : refusal.stopWith(read);
  }

  private refuse(kind: string, providerId: string | null, seenAt: string, reset: number | null, now: number): void {
    const key = PlanUsageService.keyOf(kind, providerId, null);
    const windows = this.usages.get(key)?.windows ?? [];
    const refusal = AccountRefusal.of(this.refusals.get(key) ?? null, seenAt, reset, windows, now);
    if (!Object.isNull(refusal))
      this.holdRefusal(kind, providerId, refusal, refusal.stopWith(LimitStop.of(windows, seenAt, now)));
  }

  private holdRefusal(kind: string, providerId: string | null, refusal: AccountRefusal, stop: LimitStop): void {
    this.rememberRefusal(PlanUsageService.keyOf(kind, providerId, null), providerId, refusal);
    this.hold(kind, providerId, null, stop);
  }

  private rememberRefusal(key: string, providerId: string | null, refusal: AccountRefusal | null): void {
    if ((this.refusals.get(key) ?? null) === refusal)
      return;
    if (Object.isNull(refusal))
      this.refusals.delete(key);
    else
      this.refusals.set(key, refusal);
    this.write(providerId, null, refusal?.stop ?? null);
  }

  private isOtherPlan(kind: string, providerId: string | null, plan: string, readAt: string): boolean {
    return [...this.usages].some(([key, t]) => t.kind === kind && t.providerId === providerId && !Object.isNull(t.plan) && t.plan !== plan
      && this.planReadOf(key) <= readAt);
  }

  private planReadOf(key: string): string {
    return this.planReads.get(key) ?? "";
  }

  private forgetUses(kind: string, providerId: string | null): void {
    if (!Object.isNull(providerId))
      this.accounts.set(providerId, this.accountOf(providerId) + 1);
    for (const [key, usage] of [...this.usages])
      if (usage.kind === kind && usage.providerId === providerId) {
        if (!Object.isNull(usage.pool))
          this.remember(key, providerId, usage.pool, null);
        this.resets.get(key)?.abort();
        this.resets.delete(key);
        this.refusals.delete(key);
        this.planReads.delete(key);
        this.usages.delete(key);
      }
    this.write(providerId, null, null);
    this.events.publish(new Event(EventName.PlanUsageCleared, new PlanUsageParams(kind, providerId).toJson()));
  }

  private hold(kind: string, providerId: string | null, pool: string | null, stop: LimitStop): void {
    const key = PlanUsageService.keyOf(kind, providerId, pool);
    const kept = this.usages.get(key) ?? new PlanUsage(kind, providerId, [], stop.seenAt, null, false, null, pool);
    this.show(key, kept, stop);
  }

  private show(key: string, read: PlanUsage, stop: LimitStop | null): PlanUsage {
    const resetsAt = stop?.resetsAt ?? null;
    const windows = Object.isNull(read.pool) ? read.windows : PlanUsageService.settled(read.windows, stop);
    const usage = new PlanUsage(read.kind, read.providerId, windows, read.readAt, read.plan, !Object.isNull(stop), resetsAt, read.pool, read.resets,
      PlanUsageService.refusedOf(stop));
    if (!Object.isNull(read.pool))
      this.remember(key, read.providerId, read.pool, stop);
    this.keep(key, usage);
    this.watchReset(key, usage);

    return usage;
  }

  private remember(key: string, providerId: string | null, pool: string, stop: LimitStop | null): void {
    if ((this.stops.get(key) ?? null) === stop)
      return;
    if (Object.isNull(stop))
      this.stops.delete(key);
    else
      this.stops.set(key, stop);
    this.write(providerId, pool, stop);
  }

  private write(providerId: string | null, pool: string | null, stop: LimitStop | null): void {
    if (Object.isNull(this.limits) || Object.isNull(providerId))
      return;
    const account = new LimitedAccount(providerId, pool);
    this.unsaved.set(account.key, new UnsavedLimit(account, stop));
    this.saveUnsaved();
  }

  private saveUnsaved(): void {
    const limits = this.limits;
    if (!Object.isNull(limits) && this.unsaved.size > 0)
      this.writes = this.writes.then(() => this.saveUnsavedAsync(limits));
  }

  private async saveUnsavedAsync(limits: AccountLimits): Promise<void> {
    for (const [key, change] of [...this.unsaved])
      try {
        const { account, stop } = change;
        await (Object.isNull(stop) ? limits.forgetAsync(account) : limits.recordAsync(account, stop.seenAt, stop.resetsAt, stop.refused));
        if (this.unsaved.get(key) === change)
          this.unsaved.delete(key);
      }
      catch (error) {
        this.log?.write(Resources.formatLimitNotSaved(key, Resources.formatFailureKind(error)));
      }
  }

  private keep(key: string, usage: PlanUsage): void {
    this.usages.set(key, usage);
    this.events.publish(new Event(EventName.PlanUsageUpdated, usage.toJson()));
  }

  private watchReset(key: string, usage: PlanUsage): void {
    this.resets.get(key)?.abort();
    this.resets.delete(key);
    if (Object.isNull(usage.usedUpUntil))
      return;
    const reset = new AbortController();
    this.resets.set(key, reset);
    void this.clearAtReset(key, usage, Date.parse(usage.usedUpUntil), reset.signal).catch(() => undefined);
  }

  private async clearAtReset(key: string, usage: PlanUsage, until: number, signal: AbortSignal): Promise<void> {
    while (this.timer.now() < until) {
      await this.timer.delayAsync(Math.min(until - this.timer.now(), Resources.usedUpCheckInterval), signal);
      signal.throwIfAborted();
    }
    this.reset(key, usage);
  }

  private reset(key: string, usage: PlanUsage): void {
    this.release(key, usage);
    this.renewals.watch(usage.kind, usage.providerId);
  }

  private release(key: string, usage: PlanUsage): void {
    const isRefused = this.refusals.has(key);
    this.rememberRefusal(key, usage.providerId, null);
    this.show(key, new PlanUsage(usage.kind, usage.providerId, usage.windows, usage.readAt, usage.plan, false, null, usage.pool, usage.resets),
      isRefused ? LimitStop.of(usage.windows, usage.readAt, this.timer.now()) : null);
  }

  private static keyOf(kind: string, providerId: string | null, pool: string | null): string {
    return JSON.stringify([kind, providerId, pool]);
  }

  private static refusedOf(stop: LimitStop | null): PlanWindow | null {
    return Object.isNull(stop) || Object.isNull(stop.refused) ? null : new PlanWindow(stop.refused.name, stop.refused.percent, stop.resetsAt);
  }

  private static settled(windows: readonly PlanWindow[], stop: LimitStop | null): readonly PlanWindow[] {
    if (Object.isNull(stop))
      return windows.filter(t => !t.isUsedUp);
    const until = Object.isNull(stop.resetsAt) ? Number.NEGATIVE_INFINITY : Date.parse(stop.resetsAt);
    const keeps = windows.some(t => t.isUsedUp && PlanUsageService.resetOf(t) === until);
    return windows.map(t => !t.isUsedUp || keeps && PlanUsageService.resetOf(t) <= until ? t : PlanUsageService.resetAt(t, stop.resetsAt));
  }

  private static resetOf(window: PlanWindow): number {
    return Object.isNull(window.resetsAt) ? Number.POSITIVE_INFINITY : Date.parse(window.resetsAt);
  }

  private static resetAt(t: PlanWindow, resetsAt: string | null): PlanWindow {
    return new PlanWindow(t.name, t.usedPercent, resetsAt, t.used, t.allowance, t.unlimited, t.balance, t.pool);
  }
}
