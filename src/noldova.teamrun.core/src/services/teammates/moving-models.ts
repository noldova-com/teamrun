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
import { type JsonObject, JsonReader } from "@noldova/context.json";
import {
  Chat, ChatMember, ChatMemberSettings, ChatResponder, DefaultTeammate, ProviderModel, type ProviderModelList, RequestedSettings,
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
      await this.keepChatsAsync(providerId, exactOf, transaction),
      await this.keepDefaultAsync(providerId, exactOf, transaction),
      await this.keepComposerDefaultAsync(providerId, exactOf, transaction)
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
      const json = JSON.stringify(member.withSettings(new ChatMemberSettings(model, settings.effort, settings.speed, settings.providerId)).toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateMember, [json, member.chatId, member.teammateId]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.ChatMember, Resources.memberEntityId(member.chatId, member.teammateId), ChangeOperation.Update, json,
        transaction);
      isChanged = true;
    }
    return isChanged;
  }

  private async keepChatsAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    let isChanged = false;
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectChatsWithModelByProvider, [providerId, providerId]))) {
      const chat = Chat.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      const responder = MovingModels.keptResponder(chat.responder, providerId, exactOf);
      const defaultResponder = MovingModels.keptResponder(chat.defaultResponder, providerId, exactOf);
      if (responder === chat.responder && defaultResponder === chat.defaultResponder)
        continue;
      const kept = Chat.fromJson({ ...chat.toJson(), [ProtocolResources.responderField]: responder?.toJson() ?? null,
        [ProtocolResources.defaultResponderField]: defaultResponder?.toJson() ?? null });
      const json = JSON.stringify(kept.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateChat, [json, kept.updatedAt, kept.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Chat, kept.id, ChangeOperation.Update, json, transaction);
      isChanged = true;
    }
    return isChanged;
  }

  private async keepDefaultAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    const json = await this.readPreferenceAsync(Resources.defaultTeammatePreference, transaction);
    const chosen = Object.isNull(json) ? null : DefaultTeammate.fromJson(json);
    if (Object.isNull(chosen) || chosen.providerId !== providerId || exactOf(chosen.requested.model) === chosen.requested.model)
      return false;
    await this.savePreferenceAsync(Resources.defaultTeammatePreference,
      new DefaultTeammate(MovingModels.withModel(chosen.requested, exactOf(chosen.requested.model)), providerId).toJson(), transaction);
    return true;
  }

  private async keepComposerDefaultAsync(providerId: string, exactOf: (model: string | null) => string | null, transaction: SqlTransaction): Promise<boolean> {
    const json = await this.readPreferenceAsync(Resources.composerDefaultPreference, transaction);
    const model = json?.[ProtocolResources.modelField] ?? null;
    if (Object.isNull(json) || !Object.isString(model) || json[ProtocolResources.providerIdField] !== providerId || exactOf(model) === model)
      return false;
    await this.savePreferenceAsync(Resources.composerDefaultPreference, { ...json, [ProtocolResources.modelField]: exactOf(model) }, transaction);
    return true;
  }

  private async readPreferenceAsync(name: string, transaction: SqlTransaction): Promise<JsonObject | null> {
    const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectPreference, [name]));
    return Object.isUndefined(record) ? null : JsonReader.parse(record.readString(Resources.jsonColumn)).toJson();
  }

  private async savePreferenceAsync(name: string, value: JsonObject, transaction: SqlTransaction): Promise<void> {
    const json = JSON.stringify(value);
    await transaction.executeAsync(new SqlQuery(Resources.upsertPreference, [name, json, new Date().toISOString()]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Preference, name, ChangeOperation.Update, json, transaction);
  }

  private static keptResponder(responder: ChatResponder | null, providerId: string, exactOf: (model: string | null) => string | null): ChatResponder | null {
    const requested = responder?.requested ?? null;
    if (Object.isNull(requested) || responder?.providerId !== providerId || exactOf(requested.model) === requested.model)
      return responder;
    return new ChatResponder(null, MovingModels.withModel(requested, exactOf(requested.model)), providerId);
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
