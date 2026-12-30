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
  type ChatMember, ChatMemberModeParams, ChatMemberParams, ChatMemberSettingsParams, ErrorCode, type Provider, ProviderRemovalEffect, ProviderUse,
  type Teammate, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import { LeavingTeammate } from "../../models/leaving-teammate.js";
import type { MovedTeammate } from "../../models/moved-teammate.js";
import type { PlacedMessage } from "../../models/placed-message.js";
import { SessionChangedLine } from "../../models/session-changed-line.js";
import { SustainChoice } from "../../models/sustain-choice.js";
import type { AccountOrders } from "../sustain/account-orders.js";
import type { SustainRouter } from "../sustain/sustain-router.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyAccounts } from "./reply-accounts.js";

export class ProviderRemovals {
  private readonly services: EngineServices;
  private readonly sustain: SustainRouter;
  private readonly accounts: ReplyAccounts;
  private readonly orders: AccountOrders;
  private readonly canReply: IEngineCallbacks["canReply"];
  private readonly unkeptFallbacksAsync: IEngineCallbacks["unkeptFallbacksAsync"];
  private readonly movedTeammateAsync: IEngineCallbacks["movedTeammateAsync"];
  private readonly windowOnAsync: IEngineCallbacks["windowOnAsync"];
  private readonly insertLineAsync: IEngineCallbacks["insertLineAsync"];

  public constructor(services: EngineServices, sustain: SustainRouter, accounts: ReplyAccounts, orders: AccountOrders, callbacks: IEngineCallbacks) {
    this.services = services;
    this.sustain = sustain;
    this.accounts = accounts;
    this.orders = orders;
    this.canReply = callbacks.canReply;
    this.unkeptFallbacksAsync = callbacks.unkeptFallbacksAsync;
    this.movedTeammateAsync = callbacks.movedTeammateAsync;
    this.windowOnAsync = callbacks.windowOnAsync;
    this.insertLineAsync = callbacks.insertLineAsync;
  }

  public async previewAsync(provider: Provider): Promise<readonly ProviderRemovalEffect[]> {
    const leaving = await this.services.context.database.connection.runInTransactionAsync(t => this.leavingAsync(provider, new Map(), t));
    return leaving.filter(t => !t.before.temporary).map(t => new ProviderRemovalEffect(t.before.id, t.use, t.goesOnWith));
  }

  public async windowsAsync(providerId: string): Promise<ReadonlyMap<string, number | null>> {
    const windows = new Map<string, number | null>();
    const others = (await this.services.providers.listAsync()).filter(t => t.id !== providerId);
    for (const teammate of (await this.services.teammates.listAsync()).filter(t => t.providerId === providerId && t.sustain && !Object.isNull(t.contextWindow))) {
      for (const next of others) {
        for (const entry of teammate.fallbacks.filter(t => t.providerId === next.id))
          windows.set(ProviderRemovals.windowKeyOf(teammate, entry), await this.windowOnAsync(teammate, next, entry.model));
      }
    }
    return windows;
  }

  public async sendOnAsync(provider: Provider, windows: ReadonlyMap<string, number | null>, transaction: SqlTransaction): Promise<readonly PlacedMessage[]> {
    const lines: PlacedMessage[] = [];
    const leaving = await this.leavingAsync(provider, windows, transaction);
    await this.orders.removeAsync(provider, transaction);
    for (const teammate of leaving) {
      if (teammate.after !== teammate.before)
        await this.services.teammates.replaceAsync(teammate.after, transaction);
      lines.push(...await this.sendMembersOnAsync(teammate, provider, transaction));
    }
    return lines;
  }

  private async leavingAsync(provider: Provider, windows: ReadonlyMap<string, number | null>,
    transaction: SqlTransaction): Promise<readonly LeavingTeammate[]> {
    const leaving: LeavingTeammate[] = [];
    for (const teammate of await this.services.teammates.listAsync(transaction)) {
      const members = await this.services.chats.listMembersOfTeammateAsync(teammate.id, transaction);
      const following = await this.orders.followingAsync(teammate, transaction);
      const use = ProviderRemovals.useOf(teammate, following, members, provider.id);
      if (use === ProviderUse.Own)
        leaving.push(await this.leavingOwnAsync(teammate, following, members, provider, windows, transaction));
      else if (!Object.isNull(use))
        leaving.push(await this.leavingOtherAsync(teammate, use, members, provider, transaction));
    }
    return leaving;
  }

  private async leavingOwnAsync(teammate: Teammate, following: Teammate, members: readonly ChatMember[], provider: Provider,
    windows: ReadonlyMap<string, number | null>, transaction: SqlTransaction): Promise<LeavingTeammate> {
    const passed = new Set([provider.id]);
    let first: MovedTeammate | null = null;
    let taken: MovedTeammate | null = null;
    for (const entry of following.sustain ? following.fallbacks.filter(t => t.providerId !== provider.id && !following.passesOver(t)) : []) {
      const next = await this.services.providers.findAsync(entry.providerId, transaction);
      const moved = Object.isNull(next) ? null : await this.ownMovedAsync(teammate, provider, next, entry, windows, transaction);
      if (Object.isNull(moved) || !this.canReply(next))
        passed.add(entry.providerId);
      else
        taken ??= moved;
      first ??= moved;
    }
    const moved = taken ?? first;
    if (Object.isNull(moved))
      return new LeavingTeammate(teammate, ProviderRemovals.isOn(teammate.worksOn, provider.id) ? teammate.withWorksOn(null) : teammate, ProviderUse.Own, null);
    const worksOn = teammate.sustain ? await this.worksOnAsync(teammate, moved.teammate, passed, provider.id, transaction)
      : ProviderRemovals.isOn(teammate.worksOn, provider.id) ? null : teammate.worksOn;
    const after = moved.teammate.withWorksOn(worksOn, worksOn === teammate.worksOn && teammate.worksOnChosen);
    const unfit = await this.unfitAsync(teammate, members, transaction);
    return new LeavingTeammate(teammate, after, ProviderUse.Own, await this.answeringAsync(after, unfit, provider.id, transaction), moved.chatModes);
  }

  private async ownMovedAsync(teammate: Teammate, provider: Provider, next: Provider, entry: TeammateFallback, windows: ReadonlyMap<string, number | null>,
    transaction: SqlTransaction): Promise<MovedTeammate | null> {
    const isSameModel = next.kind === provider.kind && entry.model === teammate.model;
    const changes = TeammateUpdateParams.of(teammate.id, {
      providerId: entry.providerId, model: entry.model, effort: entry.effort, speed: isSameModel ? teammate.speed : null,
      contextWindow: isSameModel ? teammate.contextWindow : windows.get(ProviderRemovals.windowKeyOf(teammate, entry)) ?? null,
      fallbacks: teammate.fallbacks.filter(t => t.providerId !== provider.id && (t.providerId !== entry.providerId || t.model !== entry.model))
    });
    try {
      return await this.movedTeammateAsync(teammate, changes.applyTo(teammate, new Date().toISOString()), false, transaction);
    }
    catch (error) {
      if (error instanceof ServiceException && error.info.name === ErrorCode.InvalidParams)
        return null;
      throw error;
    }
  }

  private async leavingOtherAsync(teammate: Teammate, use: ProviderUse, members: readonly ChatMember[], provider: Provider,
    transaction: SqlTransaction): Promise<LeavingTeammate> {
    const fallbacks = teammate.fallbacks.filter(t => t.providerId !== provider.id);
    const listed = fallbacks.length === teammate.fallbacks.length ? teammate
      : TeammateUpdateParams.of(teammate.id, { fallbacks }).applyTo(teammate, new Date().toISOString());
    const passed = await this.unfitAsync(listed, members, transaction);
    for (const { providerId } of [ProviderRemovals.ownOf(listed), ...fallbacks])
      if (!this.canReply(await this.services.providers.findAsync(providerId, transaction)))
        passed.add(providerId);
    const worksOn = teammate.sustain ? await this.worksOnAsync(teammate, listed, passed, provider.id, transaction) : null;
    const after = ProviderRemovals.isOn(teammate.worksOn, provider.id) ? listed.withWorksOn(worksOn) : listed;
    return new LeavingTeammate(teammate, after, use, await this.answeringAsync(after, passed, provider.id, transaction));
  }

  private async worksOnAsync(before: Teammate, after: Teammate, passed: ReadonlySet<string>, leftId: string,
    transaction: SqlTransaction): Promise<TeammateFallback> {
    const { worksOn } = before;
    if (after.sustain && !Object.isNull(worksOn) && worksOn.providerId !== leftId
      && this.canReply(await this.services.providers.findAsync(worksOn.providerId, transaction)))
      return worksOn;
    return this.sustain.chooseAsync(after, ProviderRemovals.ownOf(after), passed, null, transaction);
  }

  private async unfitAsync(teammate: Teammate, members: readonly ChatMember[], transaction: SqlTransaction): Promise<Set<string>> {
    const unkept: ReadonlySet<string>[] = [];
    for (const member of members.filter(t => ProviderRemovals.isFollowing(t)))
      unkept.push(await this.unkeptFallbacksAsync(teammate, member.chatId, AnswerLimit.none, transaction));
    return new Set([...unkept[0] ?? []].filter(t => unkept.every(u => u.has(t))));
  }

  private async answeringAsync(answering: Teammate, passed: ReadonlySet<string>, leftId: string,
    transaction: SqlTransaction): Promise<TeammateFallback | null> {
    const after = await this.orders.followingAsync(answering, transaction, leftId);
    const own = ProviderRemovals.ownOf(after);
    const entry = await this.sustain.chooseAsync(after, own, passed, await this.sustain.currentOfAsync(after, null, transaction), transaction,
      this.sustain.pinnedOf(after, null));
    return (await this.accounts.accountOfAsync(new SustainChoice(after, own, entry), transaction)).canReply ? entry : null;
  }

  private async sendMembersOnAsync(leaving: LeavingTeammate, provider: Provider, transaction: SqlTransaction): Promise<readonly PlacedMessage[]> {
    const { before, after, chatModes } = leaving;
    const { chats } = this.services;
    const lines: PlacedMessage[] = [];
    for (const member of await chats.listMembersOfTeammateAsync(before.id, transaction)) {
      const place = new ChatMemberParams(member.chatId, before.id);
      if (!Object.isNull(chatModes))
        await this.takeModeAsync(member, chatModes.get(member.chatId) ?? null, transaction);
      if (!ProviderRemovals.isFollowing(member))
        continue;
      if (ProviderRemovals.isOn(member.worksOn, provider.id))
        await chats.setMemberWorksOnAsync(place, null, transaction);
      const next = !Object.isNull(member.nativeSessionId) && (member.sessionProviderId ?? before.providerId) === provider.id
        ? await this.nextInAsync(after, member.chatId, provider.id, transaction) : null;
      if (!Object.isNull(next))
        lines.push(await this.insertLineAsync(member.chatId, SessionChangedLine.ofRemovedProvider(after, provider, next), transaction));
    }
    return lines;
  }

  private async nextInAsync(teammate: Teammate, chatId: string, leftId: string, transaction: SqlTransaction): Promise<Provider | null> {
    const { provider, canReply } = await this.accounts.nextInAsync(teammate, chatId, AnswerLimit.none, transaction);
    return teammate.providerId !== leftId && canReply ? provider : null;
  }

  private async takeModeAsync(member: ChatMember, mode: string | null, transaction: SqlTransaction): Promise<void> {
    const { chats } = this.services;
    const { chatId, teammateId } = member;
    if (ProviderRemovals.isFollowing(member) && !Object.isNull(member.nativeSessionId) && Object.isNull(member.sessionProviderId))
      await chats.returnMemberAsync(new ChatMemberParams(chatId, teammateId), mode, transaction);
    else if (ProviderRemovals.isFollowing(member)) {
      await chats.setMemberModeAsync(new ChatMemberModeParams(chatId, teammateId, mode), transaction);
      await chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chatId, teammateId, null), transaction);
    }
    else if (!Object.isNull(mode))
      await chats.setMemberModeAsync(new ChatMemberModeParams(chatId, teammateId, mode), transaction);
  }

  private static useOf(teammate: Teammate, following: Teammate, members: readonly ChatMember[], providerId: string): ProviderUse | null {
    if (teammate.providerId === providerId)
      return ProviderUse.Own;
    if (following.sustain && [following.worksOn, ...members.filter(t => ProviderRemovals.isFollowing(t)).map(t => t.worksOn)]
      .some(t => ProviderRemovals.isOn(t, providerId)))
      return ProviderUse.WorksOn;
    if (members.some(t => t.settings?.providerId === providerId))
      return ProviderUse.Chat;
    return teammate.fallbacks.some(t => t.providerId === providerId) ? ProviderUse.Listed : null;
  }

  private static windowKeyOf(teammate: Teammate, entry: TeammateFallback): string {
    return JSON.stringify([teammate.id, teammate.contextWindow, entry.providerId, entry.model]);
  }

  private static ownOf(teammate: Teammate): TeammateFallback {
    return new TeammateFallback(teammate.providerId, teammate.model, teammate.effort);
  }

  private static isOn(entry: TeammateFallback | null, providerId: string): boolean {
    return entry?.providerId === providerId;
  }

  private static isFollowing(member: ChatMember): boolean {
    return Object.isNullOrUndefined(member.settings?.providerId);
  }
}
