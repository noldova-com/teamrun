/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation, type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import {
  ErrorCode, NameOrder, type ReplyUsage, Resources as ProtocolResources, ProviderModel, type ProviderModelList, Teammate, type TeammateCreateParams,
  type TeammateFallback, TeammateUpdateParams, type TeammateIdParams, TeammateName
} from "@noldova/teamrun.protocol";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IOrganizationService } from "../../interfaces/i-organization.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { Guid } from "../../models/guid.js";
import { MovedTeammate } from "../../models/moved-teammate.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { UnflushedTransaction } from "../unflushed-transaction.js";
import { DefaultNotes } from "./default-notes.js";
import { MovingModels } from "./moving-models.js";

export class TeammatesService implements ITeammatesService {
  private readonly context: DatabaseContext;
  private readonly providers: IProvidersService;
  private readonly chats: IChatsService;
  private readonly organization: IOrganizationService;
  private readonly movingModels: MovingModels;
  private readonly defaultNotes: DefaultNotes;

  public constructor(context: DatabaseContext, providers: IProvidersService, chats: IChatsService, organization: IOrganizationService) {
    this.context = context;
    this.providers = providers;
    this.chats = chats;
    this.organization = organization;
    this.movingModels = new MovingModels(context);
    this.defaultNotes = new DefaultNotes(context);
  }

  public async listAsync(transaction?: SqlTransaction): Promise<readonly Teammate[]> {
    const records = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectTeammates));
    return NameOrder.sort(records.map(t => TeammatesService.read(t)), t => t.name);
  }

  public async findAsync(teammateId: string | null, transaction?: SqlTransaction): Promise<Teammate | null> {
    if (Object.isNull(teammateId))
      return null;
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectTeammateById, [teammateId]));
    return Object.isUndefined(record) ? null : TeammatesService.read(record);
  }

  public async createAsync(params: TeammateCreateParams): Promise<Teammate> {
    return await UnflushedTransaction.runFollowedAsync(this.context.database.connection, async transaction => {
      await this.requireProviderAsync(params.providerId, transaction);
      await this.requireUniqueNameAsync(params.name, null, transaction);
      await this.requireTeammatesAsync(params.usageHandOffs, transaction);
      const now = new Date().toISOString();
      const teammate = new Teammate(Guid.createVersion7().toString(), params.name, params.role, params.providerId,
        params.harness, params.model, params.effort, now, now, params.speed, params.mode, params.contextWindow, params.usageHandOffs, params.sustain,
        params.fallbacks, params.resetsSoonestFirst, null, params.temporary);
      const others = await transaction.queryAsync(new SqlQuery(Resources.selectTeammates));
      if (!teammate.temporary && others.every(t => TeammatesService.read(t).temporary))
        await this.defaultNotes.claimAsync(teammate.id, transaction);
      const json = JSON.stringify(teammate.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.insertTeammate,
        [teammate.id, TeammateName.key(teammate.name), json, now, now]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.Teammate, teammate.id, ChangeOperation.Insert, json, transaction);
      return teammate;
    });
  }

  public async updateAsync(params: TeammateUpdateParams, checked: Teammate | null = null,
    movingAsync?: (current: Teammate, next: Teammate, transaction: SqlTransaction) => Promise<MovedTeammate>): Promise<Teammate> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.requireAsync(params.teammateId, transaction);
      if (!Object.isUndefined(params.expectedProviderId) && params.expectedProviderId !== current.providerId)
        throw new ServiceException(ErrorCode.Conflict, Resources.formatTeammateProviderChanged(current.name), [current.id]);
      if (!Object.isNull(checked) && TeammatesService.boundOf(checked) !== TeammatesService.boundOf(current))
        throw new ServiceException(ErrorCode.Conflict, Resources.formatTeammateChangedWhileChecked(current.name), [current.id]);
      const name = params.name ?? current.name;
      const providerId = params.providerId ?? current.providerId;
      await this.requireUniqueNameAsync(name, current.id, transaction);
      await this.requireTeammatesAsync(params.usageHandOffs ?? [], transaction);
      let next = params.applyTo(current, new Date().toISOString());
      if (providerId !== current.providerId) {
        await this.requireProviderAsync(providerId, transaction);
        const moved = await movingAsync?.(current, next, transaction) ?? new MovedTeammate(next, new Map<string, string>());
        next = moved.teammate;
        await this.chats.resetTeammateSessionsAsync(current.id, moved.chatModes, transaction);
      }
      const saved = await this.saveAsync(next, transaction);
      if (!Object.isUndefined(params.providerId) || current.sustain && !saved.sustain)
        await this.chats.followTeammateAsync(saved.id, transaction);
      if (params.fallbackEdits.length > 0)
        await this.chats.followFallbackEditsAsync(params, transaction);
      if (saved.name !== current.name)
        await this.retitleOrganizationChatsAsync(saved, transaction);
      return saved;
    });
  }

  private async retitleOrganizationChatsAsync(teammate: Teammate, transaction: SqlTransaction): Promise<void> {
    const title = Resources.formatOrganizationChatTitle(teammate.name);
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectTeammateOrganizationChatIds, [teammate.id])))
      await this.chats.giveTitleAsync(record.readString(Resources.idColumn), title, transaction);
  }

  public async keepExactModelsAsync(providerId: string, list: ProviderModelList): Promise<boolean> {
    return await this.movingModels.keepAsync(providerId, list);
  }

  public async clearUnlistedAsync(providerId: string, list: ProviderModelList): Promise<readonly Teammate[]> {
    const isGone = (model: string | null): boolean => !Object.isNull(model) && list.models.length > 0 && Object.isUndefined(ProviderModel.findIn(list.models, model));
    const speedOf = (model: string | null, speed: string | null): string | null =>
      ProviderModel.findIn(list.models, model)?.speeds.some(t => t.id === speed) === true ? speed : null;
    const modeOf = (mode: string | null): string | null => list.modes.length === 0 || list.modes.some(t => t.id === mode) ? mode : null;
    const unlisted = (model: string | null, speed: string | null, mode: string | null): boolean => speedOf(model, speed) !== speed || modeOf(mode) !== mode;
    const windowOf = (model: string | null, window: number | null): number | null =>
      isGone(model) || Object.isNull(window) || ProviderModel.findIn(list.models, model)?.contextWindows?.allows(window) === true ? window : null;
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const cleared: Teammate[] = [];
      for (const u of (await this.listAsync(transaction)).filter(t => t.providerId === providerId
        && (unlisted(t.model, t.speed, t.mode) || windowOf(t.model, t.contextWindow) !== t.contextWindow)))
        cleared.push(await this.saveAsync(new Teammate(u.id, u.name, u.role, u.providerId, u.harness, u.model, u.effort, u.createdAt, new Date().toISOString(),
          speedOf(u.model, u.speed), modeOf(u.mode), windowOf(u.model, u.contextWindow), u.usageHandOffs, u.sustain, u.fallbacks, u.resetsSoonestFirst,
          null, u.temporary, u.worksOn, u.worksOnChosen, u.askUsage), transaction));
      return cleared;
    });
  }

  public async setWorksOnAsync(teammate: Teammate, entry: TeammateFallback | null, transaction?: SqlTransaction, isChosen: boolean = false): Promise<boolean> {
    if (Object.isUndefined(transaction))
      return await this.context.database.connection.runInTransactionAsync(t => this.setWorksOnAsync(teammate, entry, t, isChosen));
    const current = await this.findAsync(teammate.id, transaction);
    if (Object.isNull(current) || teammate.sustain && !current.sustain && !isChosen && !Object.isNull(entry) || current.providerId !== teammate.providerId
      || !isChosen && (!current.isWorkingOn(teammate.worksOn) || current.worksOnChosen !== teammate.worksOnChosen))
      return false;
    if (current.isWorkingOn(entry) && current.worksOnChosen === isChosen)
      return false;
    await this.saveAsync(current.withWorksOn(entry, isChosen), transaction);
    return true;
  }

  public async recordAskUsageAsync(id: string, usage: ReplyUsage): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.findAsync(id, transaction);
      if (!Object.isNull(current))
        await this.saveAsync(Teammate.fromJson({ ...current.toJson(), [ProtocolResources.askUsageField]: usage.toJson() }), transaction);
    });
  }

  public async replaceAsync(teammate: Teammate, transaction: SqlTransaction): Promise<void> {
    await this.saveAsync(teammate, transaction);
  }

  private async saveAsync(teammate: Teammate, transaction: SqlTransaction): Promise<Teammate> {
    const json = JSON.stringify(teammate.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateTeammate, [TeammateName.key(teammate.name), json, teammate.updatedAt, teammate.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Teammate, teammate.id, ChangeOperation.Update, json, transaction);
    return teammate;
  }

  public async deleteAsync(params: TeammateIdParams): Promise<readonly string[]> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const teammate = await this.requireAsync(params.teammateId, transaction);
      await this.chats.removeTeammateMembersAsync(teammate.id, transaction);
      const departed = await this.organization.removeTeammateAsync(teammate.id, transaction);
      await transaction.executeAsync(new SqlQuery(Resources.deleteTeammate, [teammate.id]));
      await this.context.personFlags.removeTeammateAsync(teammate.id, transaction);
      await this.context.branchPushes.removeTeammateAsync(teammate.id, transaction);
      await this.context.issues.removeTeammateAsync(teammate.id, transaction);
      await this.context.recordDeletionAsync(ChangeEntity.Teammate, teammate.id, transaction);
      const updatedAt = new Date().toISOString();
      for (const other of (await this.listAsync(transaction)).filter(t => t.usageHandOffs.includes(teammate.id)))
        await this.saveAsync(TeammateUpdateParams.of(other.id, { usageHandOffs: other.usageHandOffs.filter(t => t !== teammate.id) }).applyTo(other, updatedAt), transaction);
      return departed;
    });
  }

  private async requireAsync(teammateId: string, transaction: SqlTransaction): Promise<Teammate> {
    const teammate = await this.findAsync(teammateId, transaction);
    if (Object.isNull(teammate))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatTeammateNotFound(teammateId), [teammateId]);
    return teammate;
  }

  private async requireProviderAsync(providerId: string, transaction: SqlTransaction): Promise<void> {
    if (Object.isNull(await this.providers.findAsync(providerId, transaction)))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(providerId), [providerId]);
  }

  private async requireTeammatesAsync(teammateIds: readonly string[], transaction: SqlTransaction): Promise<void> {
    for (const teammateId of teammateIds)
      await this.requireAsync(teammateId, transaction);
  }

  private async requireUniqueNameAsync(name: string, exceptId: string | null, transaction: SqlTransaction): Promise<void> {
    const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectTeammateByName, [TeammateName.key(name)]));
    if (!Object.isUndefined(record) && TeammatesService.read(record).id !== exceptId)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatTeammateNameTaken(name), [name]);
  }

  private static boundOf(teammate: Teammate): string {
    return JSON.stringify([teammate.providerId, teammate.model, teammate.contextWindow]);
  }

  private static read(record: DataRecord): Teammate {
    return Teammate.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
  }
}
