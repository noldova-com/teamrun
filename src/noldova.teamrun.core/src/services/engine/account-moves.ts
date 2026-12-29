/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import {
  AuthStatus, ChatIdParams, ChatMemberParams, ErrorCode, type Provider, type Teammate, TeammateFallback, TeammateMoveRefusal, TeammateMoveResult,
  type TeammateMoveToParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import { AccountMove } from "../../models/account-move.js";
import { Resources } from "../../resources.js";
import type { AccountOrders } from "../sustain/account-orders.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { EngineServices } from "./engine-services.js";

export class AccountMoves {
  private readonly services: EngineServices;
  private readonly sustain: SustainRouter;
  private readonly orders: AccountOrders;
  private readonly timer: ITimer;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly unkeptFallbacksAsync: IEngineCallbacks["unkeptFallbacksAsync"];

  public constructor(services: EngineServices, sustain: SustainRouter, orders: AccountOrders, timer: ITimer, callbacks: IEngineCallbacks) {
    this.services = services;
    this.sustain = sustain;
    this.orders = orders;
    this.timer = timer;
    this.canReply = callbacks.canReply;
    this.unkeptFallbacksAsync = callbacks.unkeptFallbacksAsync;
  }

  public async moveAsync(params: TeammateMoveToParams): Promise<readonly TeammateMoveResult[]> {
    const provider = await this.services.providers.findAsync(params.providerId);
    if (Object.isNull(provider))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(params.providerId), [params.providerId]);
    const moves: AccountMove[] = [];
    for (const teammate of await this.namedAsync(params))
      moves.push(await this.weighAsync(teammate, provider, params));
    await this.services.context.database.connection.runInTransactionAsync(async transaction => {
      for (const { teammate, entry, reason } of moves)
        if (!Object.isNull(entry) && Object.isNull(reason))
          await this.saveAsync(teammate, entry, params.chatId, transaction);
    });
    const results: TeammateMoveResult[] = [];
    for (const move of moves)
      results.push(await this.resultOfAsync(move, provider, params.chatId));
    return results;
  }

  private async namedAsync(params: TeammateMoveToParams): Promise<readonly Teammate[]> {
    const { chats, teammates } = this.services;
    const chat = Object.isNull(params.chatId) ? null : await chats.findAsync(params.chatId);
    if (!Object.isNull(params.chatId) && Object.isNull(chat))
      throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [params.chatId]);
    const members = Object.isNull(chat) ? [] : (await chats.listMembersAsync(new ChatIdParams(chat.id))).map(t => t.teammateId);
    const named: Teammate[] = [];
    for (const id of params.teammateIds.length > 0 ? params.teammateIds : members) {
      const teammate = await teammates.findAsync(id);
      if (Object.isNull(teammate))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(id), [id]);
      if (!Object.isNull(chat) && !members.includes(id))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatMemberNotFound(chat.title), [chat.id, id]);
      named.push(teammate);
    }
    return named;
  }

  private async weighAsync(teammate: Teammate, provider: Provider, params: TeammateMoveToParams): Promise<AccountMove> {
    const called = await this.orders.followingAsync(Object.isNull(params.chatId) ? teammate
      : await this.services.chats.teammateInAsync(teammate, params.chatId));
    const entries = [new TeammateFallback(called.providerId, called.model, called.effort), ...called.takeOvers];
    const entry = await this.entryOfAsync(entries.filter(t => t.providerId === provider.id), params.model);
    if (!called.sustain)
      return new AccountMove(teammate, entry, TeammateMoveRefusal.SustainOff);
    if (Object.isNull(entry))
      return new AccountMove(teammate, null, TeammateMoveRefusal.NotListed);
    if (!this.canReply(provider))
      return new AccountMove(teammate, entry, TeammateMoveRefusal.CannotReply);
    if (await this.sustain.isEntryOutAsync(entry))
      return new AccountMove(teammate, entry, TeammateMoveRefusal.UsedUp);
    return new AccountMove(teammate, entry, await this.isUnfitAsync(teammate, called, provider, params.chatId) ? TeammateMoveRefusal.ModeUnfit : null);
  }

  private async entryOfAsync(entries: readonly TeammateFallback[], model: string | null | undefined): Promise<TeammateFallback | null> {
    if (Object.isUndefined(model))
      return entries[0] ?? null;
    const exact = entries.find(t => t.model === model);
    if (!Object.isUndefined(exact))
      return exact;
    for (const entry of entries)
      if ((await this.sustain.accountOfAsync(entry)).key === (await this.sustain.accountOfAsync(new TeammateFallback(entry.providerId, model))).key)
        return entry;
    return null;
  }

  private async isUnfitAsync(teammate: Teammate, called: Teammate, provider: Provider, chatId: string | null): Promise<boolean> {
    if (!Object.isNull(chatId))
      return (await this.unkeptFallbacksAsync(called, chatId, AnswerLimit.none)).has(provider.id);
    const { chats, context } = this.services;
    const following = (await context.database.connection.runInTransactionAsync(t => chats.listMembersOfTeammateAsync(teammate.id, t)))
      .filter(t => !teammate.isOnAnotherProvider(t.settings));
    for (const member of following)
      if (!(await this.unkeptFallbacksAsync(teammate, member.chatId, AnswerLimit.none)).has(provider.id))
        return false;
    return following.length > 0;
  }

  private async saveAsync(teammate: Teammate, entry: TeammateFallback, chatId: string | null, transaction: SqlTransaction): Promise<void> {
    const { chats, teammates } = this.services;
    if (!Object.isNull(chatId)) {
      await chats.setMemberWorksOnAsync(new ChatMemberParams(chatId, teammate.id), entry, transaction);
      return;
    }
    await teammates.setWorksOnAsync(teammate, entry, transaction, true);
    await chats.followTeammateAsync(teammate.id, transaction);
  }

  private async resultOfAsync(move: AccountMove, provider: Provider, chatId: string | null): Promise<TeammateMoveResult> {
    const { teammate, entry, reason } = move;
    const now = await this.services.teammates.findAsync(teammate.id);
    const member = Object.isNull(chatId) ? null : await this.services.chats.findMemberAsync(new ChatMemberParams(chatId, teammate.id));
    const resetsAt = reason === TeammateMoveRefusal.UsedUp && !Object.isNull(entry) ? await this.sustain.resetOfAsync(entry) : null;
    const everywhere = teammate.isOnAnotherProvider(member?.settings ?? null) ? null : now?.worksOn ?? null;
    return new TeammateMoveResult(teammate.id, member?.worksOn ?? everywhere, reason, resetsAt, Object.isNull(reason)
      ? Resources.formatTeammateMoved(teammate.name, provider.label)
      : Resources.formatTeammateNotMoved(teammate.name, this.whyOf(reason, provider, resetsAt)));
  }

  private whyOf(reason: TeammateMoveRefusal, provider: Provider, resetsAt: string | null): string {
    switch (reason) {
      case TeammateMoveRefusal.SustainOff:
        return Resources.sustainIsOff;
      case TeammateMoveRefusal.NotListed:
        return Resources.formatAccountNotListed(provider.label);
      case TeammateMoveRefusal.UsedUp:
        return Resources.formatAccountUsedUp(provider.label, resetsAt, new Date(this.timer.now()));
      case TeammateMoveRefusal.CannotReply:
        return `${provider.label} ${AccountMoves.stateOf(provider)}`;
      case TeammateMoveRefusal.ModeUnfit:
        return Resources.formatAccountModeUnfit(provider.label);
    }
  }

  private static stateOf(provider: Provider): string {
    if (!provider.enabled)
      return Resources.sustainTurnedOff;
    return provider.authStatus === AuthStatus.LoggedOut ? Resources.sustainSignedOut : Resources.sustainKindMissing;
  }
}
