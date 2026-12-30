/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { resolve } from "node:path";

import "@noldova/context.core";
import { type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import {
  type ChatIdParams, Draft, type DraftDiscardParams, type DraftReadParams, type DraftSaveParams, DraftState, DraftWrite, ErrorCode,
  type MessageAttachment
} from "@noldova/teamrun.protocol";

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { SaveUnfinishedException } from "../../exceptions/save-unfinished.exception.js";
import type { IDraftsService } from "../../interfaces/i-drafts.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { AttachmentStore } from "../engine/attachment-store.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { AttachmentRemovals } from "../removals/attachment-removals.js";

export class DraftsService implements IDraftsService {
  private readonly context: DatabaseContext;
  private readonly attachments: AttachmentStore;
  private readonly log: ILog;
  private readonly removals: AttachmentRemovals;

  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog) {
    this.context = context;
    this.attachments = attachments;
    this.log = log;
    this.removals = new AttachmentRemovals(context, attachments, log);
  }

  public async saveAsync(params: DraftSaveParams): Promise<Draft> {
    let written: readonly MessageAttachment[] = [];
    let dropped: readonly string[] = [];
    let draft: Draft;
    try {
      draft = await this.context.database.connection.runInTransactionAsync(async transaction => {
        await this.requireChatAsync(params.chatId, transaction);
        const earlier = AttachmentNames.draft(params.chatId, await this.pathsAsync(params.chatId, transaction));
        const revision = await this.nextRevisionAsync(params, transaction);
        const files = this.attachments.saveDraft(params.chatId, params.attachments);
        const given = new Set(params.attachments.flatMap(t => Object.isNull(t.path) ? [] : [resolve(t.path)]));
        written = files.filter(t => !given.has(t.path));
        const held = AttachmentNames.draft(params.chatId, files.map(t => t.path));
        dropped = earlier.filter(t => !held.includes(t));
        const saved = new Draft(params.chatId, params.text, files, [], revision, new Date().toISOString(), params.answeredFlags,
          params.write?.id ?? null);
        await transaction.executeAsync(new SqlQuery(Resources.upsertDraft,
          [saved.chatId, JSON.stringify(saved.toJson()), saved.revision, saved.updatedAt]));
        await this.recordAsync(params, revision, files, transaction);
        await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, held, transaction);
        await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, dropped, transaction);
        return saved;
      });
    }
    catch (error) {
      if (!(error instanceof SaveUnfinishedException))
        this.discardWritten(params.chatId, written);
      throw error;
    }
    await this.finishDraftAsync(params.chatId, dropped);
    return draft;
  }

  public async readAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Draft | null> {
    await this.requireChatAsync(params.chatId, transaction);
    const draft = await this.findAsync(params.chatId, transaction);
    if (Object.isNull(draft))
      return null;

    const present = draft.attachments.filter(t => this.attachments.exists(t));
    const missing = draft.attachments.filter(t => !present.includes(t)).map(t => t.name);
    return new Draft(draft.chatId, draft.text, present, missing, draft.revision, draft.updatedAt, draft.answeredFlags, draft.writeId);
  }

  public readStateAsync(params: DraftReadParams): Promise<DraftState> {
    return this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireChatAsync(params.chatId, transaction);
      const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectDraftWrite, [params.chatId, params.windowKey]));
      const lastWrite = Object.isUndefined(record) ? null : DraftWrite.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
      if (!Object.isNull(params.unansweredId) && params.unansweredId !== lastWrite?.id)
        await transaction.executeAsync(new SqlQuery(Resources.raiseDraftRevision, [params.chatId, new Date().toISOString()]));
      const draft = await this.readAsync(params, transaction);
      return new DraftState(await this.revisionOfAsync(params.chatId, transaction), draft, lastWrite);
    });
  }

  public async discardAsync(params: DraftDiscardParams): Promise<DraftState> {
    let dropped: readonly string[] = [];
    const state = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireChatAsync(params.chatId, transaction);
      dropped = AttachmentNames.draft(params.chatId, await this.readPathsAsync(params.chatId, transaction));
      const revision = await this.nextRevisionAsync(params, transaction);
      await transaction.executeAsync(new SqlQuery(Resources.upsertDraft, [params.chatId, null, revision, new Date().toISOString()]));
      await this.context.owedRemovals.addAsync(OwedRemovalKind.Attachment, dropped, transaction);
      return new DraftState(revision, null, await this.recordAsync(params, revision, [], transaction));
    });
    await this.finishDraftAsync(params.chatId, dropped);
    return state;
  }

  public async forgetAsync(chatId: string, transaction?: SqlTransaction): Promise<void> {
    const connection = transaction ?? this.context.database.connection;
    await connection.executeAsync(new SqlQuery(Resources.deleteDraftWrites, [chatId]));
    await connection.executeAsync(new SqlQuery(Resources.deleteDraft, [chatId]));
  }

  public async sweepWritesAsync(windowKeys: ReadonlySet<string>): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.deleteDraftWritesOfOtherWindows, [JSON.stringify([...windowKeys])]));
    });
  }

  public async removeChatFilesAsync(chatId: string): Promise<void> {
    await this.finishDraftAsync(chatId, [AttachmentNames.draftFolder(chatId)]);
    await this.removals.finishAsync([AttachmentNames.waitingFolder(chatId)],
      t => Resources.formatChatWaitingFilesNotRemoved(chatId, Resources.formatFailureReason(t)));
  }

  public async removeSentFilesAsync(chatId: string, paths: readonly string[]): Promise<void> {
    await this.removals.finishAsync(AttachmentNames.sent(paths), t => Resources.formatSentFilesNotRemoved(chatId, Resources.formatFailureReason(t)));
  }

  public async sweepAsync(): Promise<void> {
    await this.removals.finishOwedAsync();
  }

  private async finishDraftAsync(chatId: string, names: readonly string[]): Promise<void> {
    await this.removals.finishAsync(names, t => Resources.formatDraftFilesNotRemoved(chatId, Resources.formatFailureReason(t)));
  }

  private discardWritten(chatId: string, written: readonly MessageAttachment[]): void {
    try {
      for (const name of AttachmentNames.draft(chatId, written.map(t => t.path)))
        this.attachments.remove(name);
    }
    catch (error) {
      this.log.write(Resources.formatDraftFilesNotRemoved(chatId, Resources.formatFailureReason(error)));
    }
  }

  private async readPathsAsync(chatId: string, transaction: SqlTransaction): Promise<readonly string[]> {
    try {
      return await this.pathsAsync(chatId, transaction);
    }
    catch (error) {
      this.log.write(Resources.formatDraftNotRead(chatId, Resources.formatFailureReason(error)));
      return [];
    }
  }

  private async pathsAsync(chatId: string, transaction: SqlTransaction): Promise<readonly string[]> {
    return (await this.findAsync(chatId, transaction))?.attachments.map(t => t.path) ?? [];
  }

  private async findAsync(chatId: string, transaction?: SqlTransaction): Promise<Draft | null> {
    const json = (await this.selectAsync(chatId, transaction))?.readNullableString(Resources.jsonColumn) ?? null;
    return Object.isNull(json) ? null : Draft.fromJson(JsonReader.parse(json).toJson());
  }

  private async nextRevisionAsync(params: DraftSaveParams | DraftDiscardParams, transaction: SqlTransaction): Promise<number> {
    const revision = await this.revisionOfAsync(params.chatId, transaction);
    if (!Object.isNull(params.revision) && params.revision !== revision)
      throw new ServiceException(ErrorCode.Conflict, Resources.draftStale, [params.chatId]);
    return revision + 1;
  }

  private async recordAsync(
    params: DraftSaveParams | DraftDiscardParams, revision: number, files: readonly MessageAttachment[], transaction: SqlTransaction): Promise<DraftWrite | null> {
    if (Object.isNull(params.write))
      return null;

    const write = new DraftWrite(params.write.id, revision, files);
    await transaction.executeAsync(new SqlQuery(Resources.upsertDraftWrite, [params.chatId, params.write.windowKey, JSON.stringify(write.toJson())]));
    return write;
  }

  private async revisionOfAsync(chatId: string, transaction: SqlTransaction): Promise<number> {
    return (await this.selectAsync(chatId, transaction))?.readInteger(Resources.revisionColumn) ?? 0;
  }

  private async selectAsync(chatId: string, transaction?: SqlTransaction): Promise<DataRecord | undefined> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectDraft, [chatId]));
    return record;
  }

  private async requireChatAsync(chatId: string, transaction?: SqlTransaction): Promise<void> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectChatById, [chatId]));
    if (Object.isUndefined(record))
      throw new ServiceException(ErrorCode.NotFound, Resources.chatNotFound, [chatId]);
  }
}
