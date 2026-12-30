/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type FactoryProvider, inject, type Signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import type { PersonFlag, TeammateLastReply } from "@noldova/teamrun.protocol";

import { TeammateStopReason } from "../enums/teammate-stop-reason";
import { RequestOutOfSight } from "../models/request-out-of-sight";
import { SignedOutAccount } from "../models/signed-out-account";
import { WaitingNote } from "../models/waiting-note";
import { ChatStoreService } from "./chat-store.service";
import { PersonFlagStoreService } from "./person-flag-store.service";
import { TeammateStatusStoreService } from "./teammate-status-store.service";

export class NeedsYouService {
  public static readonly provider: FactoryProvider =
    { provide: NeedsYouService, useFactory: (): NeedsYouService => NeedsYouService.of(inject(WindowPartTokens.context)) };

  private static readonly services: WeakMap<IWindowPartContext, NeedsYouService> = new WeakMap();

  private readonly store: ChatStoreService;
  private readonly statuses: TeammateStatusStoreService;
  private readonly kept: PersonFlagStoreService;

  public readonly requests: Signal<readonly RequestOutOfSight[]> = computed(() => {
    const names = new Map(this.store.workingReplies().map(t => [t.id, this.store.teammate(t.teammateId)?.name ?? null]));
    return this.store.pendingApprovals().flatMap(t => {
      const chat = this.store.chatOfReply(t.messageId);
      return Object.isNull(chat) ? [] : [new RequestOutOfSight(t, new WaitingNote(chat.id, t.messageId, names.get(t.messageId) ?? null, t.createdAt))];
    }).toSorted((a, b) => Date.parse(b.approval.createdAt) - Date.parse(a.approval.createdAt));
  }, { equal: RequestOutOfSight.sameAll });
  public readonly accounts: Signal<readonly SignedOutAccount[]> = computed(() => this.store.providers().flatMap(t => {
    const replies = this.stoppedRepliesOf(t.id);
    const [last] = replies;
    return Object.isUndefined(last) ? [] : [new SignedOutAccount(t.id, t.label, last, replies)];
  }).toSorted((a, b) => Date.parse(b.last.endedAt) - Date.parse(a.last.endedAt)));
  public readonly flags: Signal<readonly PersonFlag[]> = computed(() =>
    this.kept.flags().filter(t => !Object.isNull(this.store.conversation(t.chatId))).toReversed());
  public readonly count: Signal<number> = computed(() => this.requests().length + this.accounts().length + this.flags().length);

  public constructor(store: ChatStoreService, statuses: TeammateStatusStoreService, kept: PersonFlagStoreService) {
    this.store = store;
    this.statuses = statuses;
    this.kept = kept;
  }

  public static of(context: IWindowPartContext): NeedsYouService {
    const found = NeedsYouService.services.get(context);
    if (!Object.isUndefined(found))
      return found;
    const service = new NeedsYouService(ChatStoreService.of(context), TeammateStatusStoreService.of(context), PersonFlagStoreService.of(context));
    NeedsYouService.services.set(context, service);
    return service;
  }

  public static release(context: IWindowPartContext): void {
    NeedsYouService.services.delete(context);
  }

  private stoppedRepliesOf(providerId: string): readonly TeammateLastReply[] {
    return this.store.teammates().filter(t => t.providerId === providerId && this.statuses.stopReasonOf(t.id)() === TeammateStopReason.SignedOut)
      .map(t => this.statuses.lastReplyOf(t.id)()).filter(t => !Object.isNull(t)).filter(t => t.providerId === providerId)
      .toSorted((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt));
  }
}
