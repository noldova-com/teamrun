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

  public rowsOf(teammate: Teammate, members: readonly ChatMember[] = []): readonly AccountMoveRow[] {
    const session = members.filter(t => t.teammateId === teammate.id).map(t => AccountMoves.sessionOf(teammate, t)).at(0) ?? null;
    const following = this.store.following(teammate);
    return this.rows(new Map([[following, following.worksOn ?? session ?? AccountMoves.ownOf(teammate)]]));
  }

  public rowsIn(members: readonly ChatMember[]): readonly AccountMoveRow[] {
    return this.rows(new Map(members.flatMap(t => this.store.teammates().filter(u => u.id === t.teammateId)
      .map(u => this.store.following(u.inChat(t.settings))).map(u => [u, AccountMoves.placeIn(u, t)] as const))));
  }

  private rows(places: ReadonlyMap<Teammate, TeammateFallback>): readonly AccountMoveRow[] {
    const teammates = [...places.keys()];
    const inUse = new Map([...places].map(([t, entry]) => [t, this.useOf(entry).at(0)?.account] as const));
    const accounts = new Map(teammates.map(t => [t, this.accountsOf(t)] as const));
    const all = [...accounts.values()].flat();
    const distinct = all.filter((t, index) => all.findIndex(u => u.account === t.account) === index);
    if (distinct.length < 2)
      return [];
    return distinct.map(t => {
      const movable = teammates.filter(u => accounts.get(u)?.some(v => v.account === t.account) === true);
      const elsewhere = teammates.filter(u => inUse.get(u) !== t.account);
      const isInUse = !movable.some(u => elsewhere.includes(u));
      const staying = elsewhere.filter(u => !movable.includes(u)).map(u => u.name);
      const stop = this.store.providerStopReason(t.provider.id);
      const label = this.labelOf(t, distinct);
      const pool = this.isPoolNamed(t, distinct) ? null : this.store.poolNameOf(t.usage);
      const state = Object.isNull(stop) ? Resources.formatSentenceStart(this.usage.leftState(t.usage, pool))
        : Resources.formatStopReason(stop, t.provider.label);
      const description = staying.length === 0 ? state : [state, Resources.formatStaysThere(staying)].join(Resources.titleSeparator);
      return new AccountMoveRow(t.entry, movable.map(u => u.id), label, description, isInUse, Object.isNull(stop) && t.hasRoom);
    });
  }

  private accountsOf(teammate: Teammate): readonly AccountUse[] {
    if (!teammate.sustain || teammate.takeOvers.length === 0)
      return [];
    return [AccountMoves.ownOf(teammate), ...teammate.takeOvers].flatMap(t => this.useOf(t));
  }

  private useOf(entry: TeammateFallback): readonly AccountUse[] {
    return this.store.providers().filter(t => t.id === entry.providerId)
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, entry.model), entry, this.store.limitPoolOf(t.kind, entry.model)));
  }

  private labelOf(account: AccountUse, accounts: readonly AccountUse[]): string {
    const provider: Provider = account.provider;
    const isOneKind = accounts.every(t => t.provider.kind === provider.kind);
    const name = isOneKind ? provider.label : ProviderChoice.ofProvider(provider, this.store.kinds()).menuLabel;
    const pool = this.isPoolNamed(account, accounts) ? this.store.limitPoolNameOf(provider.kind, account.pool) : null;
    return Object.isNull(pool) ? name : Resources.formatProviderChoice(name, pool);
  }

  private isPoolNamed(account: AccountUse, accounts: readonly AccountUse[]): boolean {
    return accounts.filter(t => t.provider.id === account.provider.id).length > 1;
  }

  private static placeIn(teammate: Teammate, member: ChatMember): TeammateFallback {
    return member.worksOn ?? teammate.worksOn ?? AccountMoves.sessionOf(teammate, member) ?? AccountMoves.ownOf(teammate);
  }

  private static sessionOf(teammate: Teammate, member: ChatMember): TeammateFallback | null {
    return [AccountMoves.ownOf(teammate), ...teammate.takeOvers].find(t => t.providerId === member.sessionProviderId) ?? null;
  }

  private static ownOf(teammate: Teammate): TeammateFallback {
    return new TeammateFallback(teammate.providerId, teammate.model, teammate.effort);
  }
}
