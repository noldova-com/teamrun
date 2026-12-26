/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type PlanUsage, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import type { ITimer } from "../../interfaces/i-timer.js";
import { LimitedAccount } from "../../models/limited-account.js";
import type { AccountLimits } from "./account-limits.js";

export class SustainRouter {
  private readonly limits: AccountLimits;
  private readonly usages: () => readonly PlanUsage[];
  private readonly usableAsync: (providerId: string, transaction?: SqlTransaction) => Promise<boolean>;
  private readonly timer: ITimer;
  private readonly poolOfAsync: (providerId: string, model: string | null, transaction?: SqlTransaction) => Promise<string | null>;

  public constructor(limits: AccountLimits, usages: () => readonly PlanUsage[], usableAsync: (providerId: string, transaction?: SqlTransaction) => Promise<boolean>, timer: ITimer,
    poolOfAsync: (providerId: string, model: string | null, transaction?: SqlTransaction) => Promise<string | null> = () => Promise.resolve(null)) {
    this.limits = limits;
    this.usages = usages;
    this.usableAsync = usableAsync;
    this.timer = timer;
    this.poolOfAsync = poolOfAsync;
  }

  public async chooseAsync(teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string> = new Set<string>(), current: string | null = null,
    transaction?: SqlTransaction): Promise<TeammateFallback> {
    return await this.nextAsync(teammate, own, tried, current, transaction) ?? own;
  }

  public async nextAsync(teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string>, current: string | null = null,
    transaction?: SqlTransaction): Promise<TeammateFallback | null> {
    if (!teammate.sustain || (!await this.isTriedAsync(own, tried, transaction) && !await this.isEntryOutAsync(own, transaction)))
      return own;
    const left: TeammateFallback[] = [];
    for (const entry of await this.leftAsync(teammate, transaction))
      if (!await this.isTriedAsync(entry, tried, transaction))
        left.push(entry);
    return left.find(t => t.providerId === current) ?? left[0] ?? null;
  }

  public async accountOfAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<LimitedAccount> {
    return new LimitedAccount(entry.providerId, await this.poolOfAsync(entry.providerId, entry.model, transaction));
  }

  public async isTriedAsync(entry: TeammateFallback, tried: ReadonlySet<string>, transaction?: SqlTransaction): Promise<boolean> {
    return (await this.accountOfAsync(entry, transaction)).isIn(tried);
  }

  public async resetOfAsync(entry: TeammateFallback): Promise<string | null> {
    const account = await this.accountOfAsync(entry);
    const kept = Object.isNull(account.pool) ? await this.limits.resetOfAsync(account) : null;
    return kept ?? this.usageOf(account)?.usedUpUntil ?? null;
  }

  public async isOutAsync(teammate: Teammate, unkept: ReadonlySet<string> = new Set<string>()): Promise<boolean> {
    return await this.isEntryOutAsync(new TeammateFallback(teammate.providerId, teammate.model)) && (!teammate.sustain || (await this.leftAsync(teammate)).every(t => unkept.has(t.providerId)));
  }

  public async isEntryOutAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<boolean> {
    const account = await this.accountOfAsync(entry, transaction);
    const usage = this.usageOf(account);
    return Object.isNull(account.pool) ? this.limits.isOutAsync(account, this.timer.now(), usage, transaction) : usage?.usedUp === true;
  }

  private async leftAsync(teammate: Teammate, transaction?: SqlTransaction): Promise<readonly TeammateFallback[]> {
    const left: TeammateFallback[] = [];
    for (const fallback of teammate.takeOvers)
      if (await this.usableAsync(fallback.providerId, transaction) && !await this.isEntryOutAsync(fallback, transaction))
        left.push(fallback);
    if (!teammate.resetsSoonestFirst)
      return left;
    const own = left.filter(t => t === teammate.ownEntry);
    const listed = left.filter(t => t !== teammate.ownEntry);
    const resets = new Map<TeammateFallback, number>();
    for (const entry of listed)
      resets.set(entry, this.soonestReset(await this.accountOfAsync(entry, transaction)));
    return [...own, ...listed.toSorted((a, b) => SustainRouter.compare(resets.get(a)!, resets.get(b)!))];
  }

  private soonestReset(account: LimitedAccount): number {
    const resets = (this.usageOf(account)?.windows ?? []).flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
    return resets.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...resets);
  }

  private static compare(a: number, b: number): number {
    return a === b ? 0 : a < b ? -1 : 1;
  }

  private usageOf(account: LimitedAccount): PlanUsage | null {
    return this.usages().find(t => t.providerId === account.providerId && t.pool === account.pool) ?? null;
  }
}
