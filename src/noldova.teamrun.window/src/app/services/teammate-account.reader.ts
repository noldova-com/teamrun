/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MessageStatus, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import { AccountUse } from "../models/account-use";
import { TeammateAccounts } from "../models/teammate-accounts";
import type { ChatStoreService } from "./chat-store.service";

export class TeammateAccountReader {
  private readonly store: ChatStoreService;

  public constructor(store: ChatStoreService) {
    this.store = store;
  }

  public read(conversationId: string, teammate: Teammate, model: string | null): TeammateAccounts | null {
    const [own] = this.usesOf(new TeammateFallback(teammate.providerId, model));
    if (Object.isUndefined(own))
      return null;
    const listed = [own, ...teammate.sustain ? this.takeOversOf(teammate) : []];
    const uses = listed.filter((t, index) => listed.findIndex(u => u.provider.id === t.provider.id && u.usage === t.usage) === index);
    const replying = this.replyingOn(conversationId, teammate.id);
    const running = uses.filter(t => t.provider.id === replying);
    const session = this.store.sessionProviderOf(conversationId, teammate.id);
    const inUse = running.find(t => t.hasRoom) ?? running.at(0)
      ?? [own, ...uses.filter(t => t.provider.id === session), ...uses].find(t => t.hasRoom) ?? own;
    return new TeammateAccounts(inUse, uses.filter(t => t !== inUse).toSorted((a, b) => Number(b.hasRoom) - Number(a.hasRoom)));
  }

  private takeOversOf(teammate: Teammate): readonly AccountUse[] {
    const usable = teammate.takeOvers.filter(t => Object.isNull(this.store.providerStopReason(t.providerId)));
    const first = usable.filter(t => t === teammate.ownEntry).flatMap(t => this.usesOf(t));
    const listed = usable.filter(t => t !== teammate.ownEntry).flatMap(t => this.usesOf(t));
    return [...first, ...teammate.resetsSoonestFirst ? listed.toSorted((a, b) => AccountUse.compareResets(a, b)) : listed];
  }

  private usesOf(entry: TeammateFallback): readonly AccountUse[] {
    return this.store.providers().filter(t => t.id === entry.providerId)
      .map(t => new AccountUse(t, this.store.planUsageOf(t.kind, t.id, entry.model)));
  }

  private replyingOn(conversationId: string, teammateId: string): string | null {
    return this.store.workingReplies().find(t => t.chatId === conversationId && t.teammateId === teammateId && t.status !== MessageStatus.Pending)
      ?.provenance?.providerId ?? null;
  }
}
