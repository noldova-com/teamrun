/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type AccountOrder, type ChatMember, type PlanUsage, SustainEntry, SustainOrder, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import type { ITimer } from "../../interfaces/i-timer.js";
import { LimitedAccount } from "../../models/limited-account.js";
import type { AccountLimits } from "./account-limits.js";

export class SustainRouter {
  private readonly limits: AccountLimits;
  private readonly usages: () => readonly PlanUsage[];
  private readonly usableAsync: (providerId: string, transaction?: SqlTransaction) => Promise<boolean>;
  private readonly timer: ITimer;
  private readonly poolOfAsync: (providerId: string, model: string | null, transaction?: SqlTransaction) => Promise<string | null>;
  private readonly kindOfAsync: (providerId: string, transaction?: SqlTransaction) => Promise<string>;

  public constructor(limits: AccountLimits, usages: () => readonly PlanUsage[], usableAsync: (providerId: string, transaction?: SqlTransaction) => Promise<boolean>, timer: ITimer,
    poolOfAsync: (providerId: string, model: string | null, transaction?: SqlTransaction) => Promise<string | null> = () => Promise.resolve(null),
    kindOfAsync: (providerId: string, transaction?: SqlTransaction) => Promise<string> = () => Promise.resolve(String.empty)) {
    this.limits = limits;
    this.usages = usages;
    this.usableAsync = usableAsync;
    this.timer = timer;
    this.poolOfAsync = poolOfAsync;
    this.kindOfAsync = kindOfAsync;
  }

  public async chooseAsync(teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string> = new Set<string>(), current: string | null = null,
    transaction?: SqlTransaction, pinned: readonly TeammateFallback[] = []): Promise<TeammateFallback> {
    return await this.nextAsync(teammate, own, tried, current, transaction, pinned) ?? await this.restingAsync(teammate, own, transaction);
  }

  private async restingAsync(teammate: Teammate, own: TeammateFallback, transaction: SqlTransaction | undefined): Promise<TeammateFallback> {
    if (Object.isNull(teammate.ownList))
      return own;
    const entries = teammate.restingEntries(own);
    for (const entry of entries)
      if (await this.usableAsync(entry.providerId, transaction))
        return entry;
    return entries.includes(own) ? own : entries[0] ?? own;
  }

  private async canTakeAsync(teammate: Teammate, entry: TeammateFallback, pinned: readonly TeammateFallback[], transaction?: SqlTransaction): Promise<boolean> {
    return SustainRouter.isOpen(teammate, entry, pinned) && await this.usableAsync(entry.providerId, transaction);
  }

  private static isOpen(teammate: Teammate, entry: TeammateFallback, pinned: readonly TeammateFallback[]): boolean {
    return !teammate.passesOver(entry) || pinned.some(t => t.providerId === entry.providerId);
  }

  public async nextAsync(teammate: Teammate, own: TeammateFallback, tried: ReadonlySet<string>, current: string | null = null,
    transaction?: SqlTransaction, pinned: readonly TeammateFallback[] = []): Promise<TeammateFallback | null> {
    if (!teammate.sustain)
      return own;
    return this.nextFromAsync(own, teammate.takeOvers, t => this.canTakeAsync(teammate, t, pinned, transaction), tried, current,
      teammate.resetsSoonestFirst, pinned, teammate, transaction);
  }

  public async nextInOrderAsync(order: AccountOrder, own: TeammateFallback, skip: ReadonlySet<string>): Promise<TeammateFallback | null> {
    const others = order.after(own.providerId).map(t => new TeammateFallback(t, own.model));
    const current = Object.isNull(order.inUse) ? null : (await this.accountOfAsync(new TeammateFallback(order.inUse, own.model))).key;
    return this.nextFromAsync(own, others, async t => !skip.has(t.providerId) && await this.usableAsync(t.providerId),
      new Set(), current, order.resetsSoonestFirst, [], null);
  }

  private async nextFromAsync(own: TeammateFallback, others: readonly TeammateFallback[], canTake: (entry: TeammateFallback) => Promise<boolean>,
    tried: ReadonlySet<string>, current: string | null, resetsSoonestFirst: boolean, pinned: readonly TeammateFallback[], teammate: Teammate | null,
    transaction?: SqlTransaction): Promise<TeammateFallback | null> {
    const entries: SustainEntry[] = [];
    for (const entry of others)
      entries.push(await this.entryOfAsync(entry, tried, await canTake(entry), transaction));
    const first = await this.entryOfAsync(own, tried, await canTake(own), transaction);
    const accounts: string[] = [];
    for (const entry of pinned)
      accounts.push((await this.accountOfAsync(entry, transaction)).key);
    const worksOn = Object.isNull(teammate) || Object.isNull(teammate.worksOn) ? pinned : [...pinned, teammate.worksOn];
    const order = new SustainOrder(first, entries, teammate?.ownEntry ?? null, resetsSoonestFirst, teammate?.ownList ?? null);
    return order.leftFrom(current, accounts, worksOn)[0]?.entry ?? null;
  }

  public async currentOfAsync(teammate: Teammate, member: ChatMember | null, transaction?: SqlTransaction): Promise<string | null> {
    if (teammate.sustain && !Object.isNull(teammate.worksOn))
      return (await this.accountOfAsync(teammate.worksOn, transaction)).key;
    return Object.isNull(member) || Object.isNull(member.nativeSessionId) ? null : member.sessionProviderId ?? teammate.providerId;
  }

  public pinnedOf(teammate: Teammate, member: ChatMember | null): readonly TeammateFallback[] {
    const chosen = teammate.sustain ? [member?.worksOn ?? null, teammate.worksOnChosen ? teammate.worksOn : null] : [];
    return chosen.filter(t => !Object.isNull(t));
  }

  public async isPinnedAsync(teammate: Teammate, member: ChatMember | null, entry: TeammateFallback): Promise<boolean> {
    for (const pinned of this.pinnedOf(teammate, member))
      if (await this.sharesLimitsAsync(pinned, entry))
        return true;
    return false;
  }

  public async holdsChoiceAsync(teammate: Teammate, chosen: TeammateFallback): Promise<boolean> {
    if (!await this.hasRoomAsync(chosen))
      return false;
    const { key } = await this.accountOfAsync(chosen);
    for (const entry of [new TeammateFallback(teammate.providerId, teammate.model), ...teammate.takeOvers])
      if ((await this.accountOfAsync(entry)).key === key)
        return true;
    return false;
  }

  public async accountOfAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<LimitedAccount> {
    return new LimitedAccount(entry.providerId, await this.poolOfAsync(entry.providerId, entry.model, transaction));
  }

  public async sharesLimitsAsync(entry: TeammateFallback, other: TeammateFallback): Promise<boolean> {
    return (await this.accountOfAsync(entry)).key === (await this.accountOfAsync(other)).key;
  }

  public async isTriedAsync(entry: TeammateFallback, tried: ReadonlySet<string>, transaction?: SqlTransaction): Promise<boolean> {
    return (await this.accountOfAsync(entry, transaction)).isIn(tried);
  }

  public async resetOfAsync(entry: TeammateFallback): Promise<string | null> {
    const account = await this.accountOfAsync(entry);
    const kept = Object.isNull(account.pool) ? await this.limits.resetOfAsync(account) : null;
    return kept ?? this.usageOf(account)?.usedUpUntil ?? null;
  }

  public async hasRoomAsync(entry: TeammateFallback): Promise<boolean> {
    return await this.usableAsync(entry.providerId) && !await this.isEntryOutAsync(entry);
  }

  public async isOutAsync(teammate: Teammate, unkept: ReadonlySet<string> = new Set<string>(),
    pinned: readonly TeammateFallback[] = []): Promise<boolean> {
    const own = new TeammateFallback(teammate.providerId, teammate.model);
    if (SustainRouter.isOpen(teammate, own, pinned) && !await this.isEntryOutAsync(own))
      return false;
    for (const entry of teammate.sustain ? teammate.takeOvers.filter(t => !unkept.has(t.providerId)) : [])
      if (await this.canTakeAsync(teammate, entry, pinned) && !await this.isEntryOutAsync(entry))
        return false;
    return true;
  }

  public async isEntryOutAsync(entry: TeammateFallback, transaction?: SqlTransaction): Promise<boolean> {
    const account = await this.accountOfAsync(entry, transaction);
    const usage = this.usageOf(account);
    return Object.isNull(account.pool) ? this.limits.isOutAsync(account, this.timer.now(), usage, transaction) : usage?.usedUp === true;
  }

  private async entryOfAsync(entry: TeammateFallback, tried: ReadonlySet<string>, isUsable: boolean, transaction?: SqlTransaction): Promise<SustainEntry> {
    const account = await this.accountOfAsync(entry, transaction);
    const isLeft = isUsable && !account.isIn(tried) && !await this.isEntryOutAsync(entry, transaction);
    return new SustainEntry(entry, account.key, await this.kindOfAsync(entry.providerId, transaction), isLeft, this.soonestReset(account));
  }

  private soonestReset(account: LimitedAccount): number {
    const resets = (this.usageOf(account)?.windows ?? []).flatMap(t => Object.isNull(t.resetsAt) ? [] : [Date.parse(t.resetsAt)]);
    return resets.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...resets);
  }

  private usageOf(account: LimitedAccount): PlanUsage | null {
    return this.usages().find(t => t.providerId === account.providerId && t.pool === account.pool) ?? null;
  }
}
