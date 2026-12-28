/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, MessageStatus, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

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
    const running = this.runningOf(conversationId, teammate.id);
    const listed = [...running, own, ...teammate.sustain ? this.takeOversOf(conversationId, teammate) : []];
    const uses = listed.filter((t, index) => listed.findIndex(u => u.isSameAs(t)) === index);
    const session = this.store.sessionProviderOf(conversationId, teammate.id);
    const inUse = running.at(0) ?? [own, ...uses.filter(t => t.provider.id === session), ...uses].find(t => t.hasRoom) ?? own;
    return new TeammateAccounts(inUse, uses.filter(t => t !== inUse).toSorted((a, b) => Number(b.hasRoom) - Number(a.hasRoom)), !inUse.isSameAs(own));
  }

  private takeOversOf(conversationId: string, teammate: Teammate): readonly AccountUse[] {
    const unfit = this.store.membersOf(conversationId).find(t => t.teammateId === teammate.id)?.unfitProviderIds ?? [];
    const usable = teammate.takeOvers.filter(t => Object.isNull(this.store.providerStopReason(t.providerId)) && !unfit.includes(t.providerId));
    const first = usable.filter(t => t === teammate.ownEntry).flatMap(t => this.usesOf(t));
    const listed = usable.filter(t => t !== teammate.ownEntry).flatMap(t => this.usesOf(t));
    return [...first, ...teammate.resetsSoonestFirst ? listed.toSorted((a, b) => AccountUse.compareResets(a, b)) : listed];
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
