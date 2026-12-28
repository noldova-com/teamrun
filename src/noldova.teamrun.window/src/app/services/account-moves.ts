/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { type ChatMember, type Provider, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AccountMoveRow } from "../models/account-move-row";
import { AccountUse } from "../models/account-use";
import { ProviderChoice } from "../models/provider-choice";
import type { ChatStoreService } from "./chat-store.service";
import type { UsageFormatterService } from "./usage-formatter.service";

export class AccountMoves {
  private readonly store: ChatStoreService;
  private readonly usage: UsageFormatterService;

  public constructor(store: ChatStoreService, usage: UsageFormatterService) {
    this.store = store;
    this.usage = usage;
  }

  public rowsOf(teammate: Teammate): readonly AccountMoveRow[] {
    return this.rows([teammate], () => undefined);
  }

  public rowsIn(members: readonly ChatMember[]): readonly AccountMoveRow[] {
    const teammates = members.flatMap(t => this.store.teammates().filter(u => u.id === t.teammateId));
    return this.rows(teammates, t => members.find(u => u.teammateId === t.id));
  }

  private rows(teammates: readonly Teammate[], memberOf: (teammate: Teammate) => ChatMember | undefined): readonly AccountMoveRow[] {
    const accounts = new Map(teammates.map(t => [t, this.accountsOf(t)] as const));
    const all = [...accounts.values()].flat();
    const distinct = all.filter((t, index) => all.findIndex(u => u.account === t.account) === index);
    if (distinct.length < 2)
      return [];
    return distinct.map(t => {
      const movable = teammates.filter(u => accounts.get(u)?.some(v => v.account === t.account) === true);
      const elsewhere = teammates.filter(u => this.inUseOf(u, memberOf(u))?.account !== t.account);
      const isInUse = !movable.some(u => elsewhere.includes(u));
      const staying = elsewhere.filter(u => !movable.includes(u)).map(u => u.name);
      const stop = this.store.providerStopReason(t.provider.id);
      const label = this.labelOf(t, distinct);
      const state = Object.isNull(stop) ? this.usage.accountState(t.usage) : Resources.formatStopReason(stop, t.provider.label);
      const description = staying.length === 0 ? state : [state, Resources.formatStaysThere(staying)].join(Resources.titleSeparator);
      return new AccountMoveRow(t.entry, movable.map(u => u.id), label, description, isInUse, Object.isNull(stop) && t.hasRoom);
    });
  }

  private accountsOf(teammate: Teammate): readonly AccountUse[] {
    if (!teammate.sustain || teammate.fallbacks.length === 0)
      return [];
    return [AccountMoves.ownOf(teammate), ...teammate.fallbacks].flatMap(t => this.useOf(t));
  }

  private inUseOf(teammate: Teammate, member: ChatMember | undefined): AccountUse | undefined {
    const chosen = teammate.inChat(member?.settings ?? null);
    const entry = member?.worksOn ?? (chosen === teammate ? teammate.worksOn : null) ?? AccountMoves.ownOf(chosen);
    return this.useOf(entry).at(0);
  }

  private useOf(entry: TeammateFallback): readonly AccountUse[] {
    return this.store.providers().filter(t => t.id === entry.providerId)
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, entry.model), entry));
  }

  private labelOf(account: AccountUse, accounts: readonly AccountUse[]): string {
    const provider: Provider = account.provider;
    const isOneKind = accounts.every(t => t.provider.kind === provider.kind);
    const name = isOneKind ? provider.label : ProviderChoice.ofProvider(provider, this.store.kinds()).menuLabel;
    const pool = accounts.filter(t => t.provider.id === provider.id).length > 1 ? this.store.limitPoolNameOf(provider.kind, account.usage?.pool ?? null) : null;
    return Object.isNull(pool) ? name : Resources.formatProviderChoice(name, pool);
  }

  private static ownOf(teammate: Teammate): TeammateFallback {
    return new TeammateFallback(teammate.providerId, teammate.model, teammate.effort);
  }
}
