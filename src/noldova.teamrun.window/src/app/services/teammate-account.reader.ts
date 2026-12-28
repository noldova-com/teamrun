/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, MessageStatus, SustainOrder, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import { AccountUse } from "../models/account-use";
import { TeammateAccounts } from "../models/teammate-accounts";
import type { ChatStoreService } from "./chat-store.service";

export class TeammateAccountReader {
  private readonly store: ChatStoreService;

  public constructor(store: ChatStoreService) {
    this.store = store;
  }

  public read(conversationId: string, teammate: Teammate, settings: ChatMemberSettings): TeammateAccounts | null {
    const [own] = this.usesOf(new TeammateFallback(teammate.providerId, settings.model, settings.effort));
    if (Object.isUndefined(own))
      return null;
    const running = this.runningOf(conversationId, teammate.id).at(0);
    const takeOvers = teammate.sustain ? this.takeOversOf(conversationId, teammate) : [];
    const worksOn = Object.isNull(teammate.worksOn) ? undefined : this.usesOf(teammate.worksOn).at(0);
    const current = running?.account ?? worksOn?.account ?? this.store.sessionProviderOf(conversationId, teammate.id);
    const uses = [own, ...takeOvers];
    const order = new SustainOrder(own.sustainEntry, takeOvers.map(t => t.sustainEntry), teammate.ownEntry, teammate.resetsSoonestFirst);
    const next = order.leftFrom(current).flatMap(t => uses.filter(u => u.entry === t.entry));
    const listed = [...Object.isUndefined(running) ? [] : [running], ...next, ...uses].filter((t, index, all) => all.findIndex(u => u.isSameAs(t)) === index);
    const inUse = running ?? next.at(0) ?? own;
    return new TeammateAccounts(inUse, listed.filter(t => !t.isSameAs(inUse)));
  }

  private takeOversOf(conversationId: string, teammate: Teammate): readonly AccountUse[] {
    const unfit = this.store.membersOf(conversationId).find(t => t.teammateId === teammate.id)?.unfitProviderIds ?? [];
    return teammate.takeOvers.filter(t => Object.isNull(this.store.providerStopReason(t.providerId)) && !unfit.includes(t.providerId))
      .flatMap(t => this.usesOf(t));
  }

  private usesOf(entry: TeammateFallback): readonly AccountUse[] {
    return this.store.providers().filter(t => t.id === entry.providerId)
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, entry.model), entry));
  }

  private runningOf(conversationId: string, teammateId: string): readonly AccountUse[] {
    const provenance = this.store.workingReplies()
      .find(t => t.chatId === conversationId && t.teammateId === teammateId && t.status !== MessageStatus.Pending)?.provenance ?? null;
    return Object.isNull(provenance) || Object.isNull(provenance.providerId) ? []
      : this.usesOf(new TeammateFallback(provenance.providerId, provenance.requested.model, provenance.requested.effort));
  }
}
