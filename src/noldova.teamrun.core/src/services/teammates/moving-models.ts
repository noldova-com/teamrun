/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { type SqlTransaction, SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import {
  Chat, ChatInheritance, ChatMember, ChatMemberSettings, ProviderModel, type ProviderModelList, RequestedSettings,
  Resources as ProtocolResources, Teammate, TeammateFallback, TeammateName, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class MovingModels {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async keepAsync(providerId: string, list: ProviderModelList): Promise<boolean> {
    if (list.models.every(t => t.movingIds.length === 0))
      return false;
    const exactOf = (model: string | null): string | null => ProviderModel.exactIdIn(list.models, model);
    return await this.context.database.connection.runInTransactionAsync(async transaction => [
      await this.keepTeammatesAsync(providerId, exactOf, transaction),
      await this.keepMembersAsync(providerId, exactOf, transaction),
      await this.keepOldChatsAsync(providerId, exactOf, transaction)
    ].some(t => t));
  }

  private async keepTeammatesAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    let isChanged = false;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectTeammates))) {
      const teammate = Teammate.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      const model = teammate.providerId === providerId ? exactOf(teammate.model) : teammate.model;
      const exact = teammate.fallbacks.map(t => t.providerId === providerId ? new TeammateFallback(t.providerId, exactOf(t.model), t.effort) : t);
      if (model === teammate.model && exact.every((t, index) => t.model === teammate.fallbacks[index]?.model))
        continue;
      const kept = MovingModels.keptTeammate(teammate, model, exact, new Date().toISOString());
      const json = JSON.stringify(kept.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateTeammate, [TeammateName.key(kept.name), json, kept.updatedAt, kept.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Teammate, kept.id, ChangeOperation.Update, json, transaction);
      isChanged = true;
    }
    return isChanged;
  }

  private async keepMembersAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    let isChanged = false;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectMembersWithModelByProvider, [providerId]))) {
      const member = ChatMember.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      const settings = member.settings!;
      const model = exactOf(settings.model);
      if (model === settings.model)
        continue;
      const moved = new ChatMemberSettings(model, settings.effort, settings.speed, settings.providerId, settings.usesDefaultEffort, settings.usesDefaultSpeed);
      const json = JSON.stringify(member.withSettings(moved).toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateMember, [json, member.chatId, member.teammateId]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.ChatMember, Resources.memberEntityId(member.chatId, member.teammateId), ChangeOperation.Update, json,
        transaction);
      isChanged = true;
    }
    return isChanged;
  }

  private async keepOldChatsAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    let isChanged = false;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectOldChatsWithModelByProvider, [providerId]))) {
      const chat = Chat.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      const left = chat.inheritance!;
      const requested = left.requested!;
      const model = exactOf(requested.model);
      if (model === requested.model)
        continue;
      const kept = new ChatInheritance(MovingModels.withModel(requested, model), providerId, left.sessionReset, left.forkedSession, left.planApproved);
      const json = JSON.stringify({ ...chat.toJson(), [ProtocolResources.inheritanceField]: kept.toJson() });
      await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, chat.updatedAt, chat.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, chat.id, ChangeOperation.Update, json, transaction);
      isChanged = true;
    }
    return isChanged;
  }

  public static keptTeammate(teammate: Teammate, model: string | null, exact: readonly TeammateFallback[], updatedAt: string): Teammate {
    const entries = [new TeammateFallback(teammate.providerId, model, teammate.effort), ...exact];
    const fallbacks = entries.filter((t, index) => index > 0 && entries.findIndex(u => u.equals(t)) === index);
    return TeammateUpdateParams.of(teammate.id, { model, fallbacks }, teammate.providerId).applyTo(teammate, updatedAt);
  }

  public static withModel(requested: RequestedSettings, model: string | null): RequestedSettings {
    return new RequestedSettings(requested.kind, model, requested.effort, requested.speed, requested.mode, requested.planFirst, requested.contextWindow);
  }
}
