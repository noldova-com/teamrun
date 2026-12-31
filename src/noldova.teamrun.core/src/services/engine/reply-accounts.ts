/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { type ChatMember, type ChatMemberSettings, ChatMemberParams, type Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { AnswerLimit } from "../../models/answer-limit.js";
import { NextAccount } from "../../models/next-account.js";
import { SustainChoice } from "../../models/sustain-choice.js";
import type { AccountOrders } from "../sustain/account-orders.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { EngineServices } from "./engine-services.js";

export class ReplyAccounts {
  private readonly services: EngineServices;
  private readonly sustain: SustainRouter;
  private readonly orders: AccountOrders;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly unkeptFallbacksAsync: IEngineCallbacks["unkeptFallbacksAsync"];
  private readonly limitRefusalAsync: IEngineCallbacks["limitRefusalAsync"];

  public constructor(services: EngineServices, sustain: SustainRouter, orders: AccountOrders, callbacks: IEngineCallbacks) {
    this.services = services;
    this.sustain = sustain;
    this.orders = orders;
    this.canReply = callbacks.canReply;
    this.unkeptFallbacksAsync = callbacks.unkeptFallbacksAsync;
    this.limitRefusalAsync = callbacks.limitRefusalAsync;
  }

  public async nextInAsync(called: Teammate, chatId: string, limit: AnswerLimit, transaction?: SqlTransaction): Promise<NextAccount> {
    if (!Object.isNull(await this.limitRefusalAsync(called, chatId, limit, transaction)))
      return new NextAccount(null, false);
    return this.accountOfAsync(await this.choiceInAsync(called, chatId, limit, null, [], transaction), transaction);
  }

  public async accountOfAsync({ own, entry }: SustainChoice, transaction?: SqlTransaction): Promise<NextAccount> {
    const { providers, registry } = this.services;
    const home = await providers.findAsync(own.providerId, transaction);
    const provider = await providers.findAsync(entry.providerId, transaction);
    return new NextAccount(provider, !Object.isNull(home) && registry.has(home.kind) && this.canReply(provider));
  }

  public async choiceInAsync(called: Teammate, chatId: string | null, limit: AnswerLimit, prepared: ChatMemberSettings | null, tried: Iterable<string>,
    transaction?: SqlTransaction): Promise<SustainChoice> {
    const member = Object.isNull(chatId) ? null : await this.services.chats.findMemberAsync(new ChatMemberParams(chatId, called.id), transaction);
    const teammate = await this.orders.followingAsync(called.inChat(member?.settings ?? null), transaction);
    const { model, effort } = prepared ?? teammate.settingsWith(member?.settings ?? null);
    const own = new TeammateFallback(teammate.providerId, model, effort);
    return this.chooseInAsync(teammate, own, member, chatId, limit, tried, transaction);
  }

  public async chooseInAsync(teammate: Teammate, own: TeammateFallback, member: ChatMember | null, chatId: string | null, limit: AnswerLimit, tried: Iterable<string>,
    transaction?: SqlTransaction): Promise<SustainChoice> {
    const unkept = Object.isNull(chatId) ? [] : await this.unkeptFallbacksAsync(teammate, chatId, limit, transaction);
    const passed = new Set([...tried, ...unkept]);
    const current = await this.sustain.currentOfAsync(teammate, member, transaction);
    const pinned = this.sustain.pinnedOf(teammate, member);
    return new SustainChoice(teammate, own, await this.sustain.chooseAsync(teammate, own, passed, current, transaction, pinned));
  }
}
