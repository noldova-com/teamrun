/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMember, ChatMemberSettings, MessageStatus, SustainOrder, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import { AccountUse } from "../models/account-use";
import { TeammateAccounts } from "../models/teammate-accounts";
import type { ChatStoreService } from "./chat-store.service";
import { ClockService } from "./clock.service";

export class TeammateAccountReader {
  private readonly store: ChatStoreService;
  private readonly clock: ClockService;

  public constructor(store: ChatStoreService, clock: ClockService = new ClockService()) {
    this.store = store;
    this.clock = clock;
  }

  public read(conversationId: string, called: Teammate, settings: ChatMemberSettings): TeammateAccounts | null {
    const teammate = this.store.following(called);
    const { model, effort } = this.ownSettings(conversationId, teammate, settings);
    const [own] = this.usesOf(new TeammateFallback(teammate.providerId, model, effort));
    if (Object.isUndefined(own))
      return null;
    const running = this.runningOf(conversationId, teammate.id).at(0);
    const takeOvers = this.store.takeOversOf(teammate, conversationId).flatMap(t => this.usesOf(t));
    const chosen = this.memberOf(conversationId, teammate)?.worksOn ?? null;
    const here = this.accountOf(chosen);
    const everywhere = this.accountOf(teammate.worksOn);
    const pinned = [here, teammate.worksOnChosen ? everywhere : null].filter(t => !Object.isNull(t));
    const current = running?.account ?? everywhere ?? this.store.sessionProviderOf(conversationId, teammate.id);
    const uses = [own, ...takeOvers];
    const isOpen = (use: AccountUse): boolean => !teammate.passesOver(use.entry) || pinned.includes(use.account);
    const now = this.clock.now();
    const order = new SustainOrder(own.sustainEntry(isOpen(own) && this.canReply(own), now), takeOvers.map(t => t.sustainEntry(isOpen(t), now)),
      teammate.ownEntry, teammate.resetsSoonestFirst, teammate.ownList);
    const worksOn = [chosen, teammate.worksOn].filter(t => !Object.isNull(t));
    const next = order.leftFrom(current, pinned, worksOn).flatMap(t => uses.filter(u => u.entry === t.entry));
    const listed = [...Object.isUndefined(running) ? [] : [running], ...next, ...uses.filter(isOpen)]
      .filter((t, index, all) => all.findIndex(u => u.isSameAs(t)) === index);
    const first = next.at(0) ?? this.restingOf(teammate, own, uses);
    const inUse = running ?? first;
    return new TeammateAccounts(inUse, listed.filter(t => !t.isSameAs(inUse)), first === own ? null : first);
  }

  private restingOf(teammate: Teammate, own: AccountUse, uses: readonly AccountUse[]): AccountUse {
    if (Object.isNull(teammate.ownList))
      return own;
    const resting = teammate.restingEntries(own.entry).flatMap(t => uses.filter(u => u.entry === t));
    return resting.find(t => this.canReply(t)) ?? own;
  }

  private canReply(use: AccountUse): boolean {
    return Object.isNull(this.store.providerStopReason(use.provider.id));
  }

  public nextSettings(conversationId: string, teammate: Teammate, settings: ChatMemberSettings, accounts: TeammateAccounts | null): ChatMemberSettings {
    const next = accounts?.next ?? null;
    if (Object.isNull(next))
      return this.ownSettings(conversationId, teammate, settings);
    const { provider, pool, entry } = next;
    const listed = new ChatMemberSettings(entry.model, entry.effort, null, provider.id);
    const chosen = this.memberOf(conversationId, teammate)?.settings ?? null;
    if (Object.isNull(chosen) || this.isOfAnotherKind(teammate, next))
      return listed;
    const wanted = Object.isNull(chosen.model) ? chosen.filledFrom(listed) : settings;
    const catalog = this.store.modelCatalogs.loadedOf(provider.kind, provider.id);
    const held = this.store.limitPoolOf(provider.kind, wanted.model) !== pool ? null : Object.isUndefined(catalog) ? wanted : catalog.offeredOf(wanted);
    return Object.isNull(held) ? listed
      : new ChatMemberSettings(held.model, held.effort, held.speed, provider.id, held.usesDefaultEffort, held.usesDefaultSpeed);
  }

  private ownSettings(conversationId: string, teammate: Teammate, settings: ChatMemberSettings): ChatMemberSettings {
    const provider = this.store.providers().find(t => t.id === teammate.providerId);
    if (Object.isUndefined(provider) || Object.isNullOrUndefined(this.memberOf(conversationId, teammate)?.settings))
      return settings;
    const catalog = this.store.modelCatalogs.loadedOf(provider.kind, provider.id);
    return Object.isUndefined(catalog) ? settings : catalog.offeredOf(settings)
      ?? (Object.isNull(teammate.ownEntry) ? teammate.settingsWith(null) : new ChatMemberSettings(null, null, null, teammate.providerId));
  }

  public isOfAnotherKind(teammate: Teammate, use: AccountUse): boolean {
    return this.store.providers().find(t => t.id === teammate.providerId)?.kind !== use.provider.kind;
  }

  private memberOf(conversationId: string, teammate: Teammate): ChatMember | undefined {
    return this.store.membersOf(conversationId).find(t => t.teammateId === teammate.id);
  }

  private accountOf(entry: TeammateFallback | null): string | null {
    return Object.isNull(entry) ? null : this.usesOf(entry).at(0)?.account ?? null;
  }

  private usesOf(entry: TeammateFallback): readonly AccountUse[] {
    return this.store.providers().filter(t => t.id === entry.providerId)
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, entry.model), entry, this.store.limitPoolOf(t.kind, entry.model)));
  }

  private runningOf(conversationId: string, teammateId: string): readonly AccountUse[] {
    const provenance = this.store.workingReplies()
      .find(t => t.chatId === conversationId && t.teammateId === teammateId && t.status !== MessageStatus.Pending)?.provenance ?? null;
    return Object.isNull(provenance) || provenance.awaitsAccount || Object.isNull(provenance.providerId) ? []
      : this.usesOf(new TeammateFallback(provenance.providerId, provenance.requested.model, provenance.requested.effort));
  }
}
