/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename } from "node:path";

import "@noldova/context.core";
import { type DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import {
  type ChatIdParams, Draft, type DraftDiscardParams, type DraftSaveParams, ErrorCode, type MessageAttachment
} from "@noldova/teamrun.protocol";

import type { IDraftsService } from "../../interfaces/i-drafts.service.js";
import type { ILog } from "../../interfaces/i-log.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { AttachmentStore } from "../engine/attachment-store.js";

export class DraftsService implements IDraftsService {
  private readonly context: DatabaseContext;
  private readonly attachments: AttachmentStore;
  private readonly log: ILog;

  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog) {
    this.context = context;
    this.attachments = attachments;
    this.log = log;
  }

  public async saveAsync(params: DraftSaveParams): Promise<Draft> {
    let restore: readonly MessageAttachment[] | null = null;
    let draft: Draft;
    try {
      draft = await this.context.database.connection.runInTransactionAsync(async transaction => {
        await this.requireChatAsync(params.chatId, transaction);
        const current = await this.findAsync(params.chatId, transaction);
        if (!Object.isNull(params.revision) && params.revision !== (current?.revision ?? 0))
          throw new ServiceException(ErrorCode.Conflict, Resources.formatDraftStale(params.chatId), [params.chatId]);
        const revision = await this.revisionOfAsync(params.chatId, transaction) + 1;
        const files = this.attachments.saveDraft(params.chatId, params.attachments);
        restore = current?.attachments ?? [];
        const saved = new Draft(params.chatId, params.text, files, [], revision, new Date().toISOString());
        await transaction.executeAsync(new SqlQuery(Resources.upsertDraft,
          [saved.chatId, JSON.stringify(saved.toJson()), saved.revision, saved.updatedAt]));
        return saved;
      });
    }
    catch (error) {
      if (!Object.isNull(restore))
        this.removeFilesExcept(params.chatId, restore);
      throw error;
    }
    this.removeFilesExcept(params.chatId, draft.attachments);
    return draft;
  }

  public async readAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Draft | null> {
    await this.requireChatAsync(params.chatId, transaction);
    const draft = await this.findAsync(params.chatId, transaction);
    if (Object.isNull(draft))
      return null;

    const present = draft.attachments.filter(t => this.attachments.exists(t));
    const missing = draft.attachments.filter(t => !present.includes(t)).map(t => t.name);
    return new Draft(draft.chatId, draft.text, present, missing, draft.revision, draft.updatedAt);
  }

  public async discardAsync(params: DraftDiscardParams): Promise<void> {
    const discarded = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.requireChatAsync(params.chatId, transaction);
      const draft = await this.findAsync(params.chatId, transaction);
      if (Object.isNull(draft) || (!Object.isNull(params.revision) && params.revision !== draft.revision))
        return false;
      await transaction.executeAsync(new SqlQuery(Resources.discardDraft, [new Date().toISOString(), params.chatId]));
      return true;
    });
    if (discarded)
      this.removeFiles(params.chatId);
  }

  public async forgetAsync(chatId: string, transaction?: SqlTransaction): Promise<void> {
    await (transaction ?? this.context.database.connection).executeAsync(new SqlQuery(Resources.deleteDraft, [chatId]));
  }

  public removeFiles(chatId: string): void {
    this.removeFilesExcept(chatId, []);
  }

  public removeChatFiles(chatId: string): void {
    this.removeFiles(chatId);
    try {
      this.attachments.removeWaitingFiles(chatId);
    }
    catch (error) {
      this.log.write(Resources.formatChatWaitingFilesNotRemoved(chatId, Resources.formatFailureReason(error)));
    }
  }

  public removeSentFiles(chatId: string, paths: readonly string[]): void {
    try {
      this.attachments.removeSent(paths);
    }
    catch (error) {
      this.log.write(Resources.formatSentFilesNotRemoved(chatId, Resources.formatFailureReason(error)));
    }
  }

  public async sweepAsync(): Promise<void> {
    for (const chatId of this.attachments.listDraftFolders())
      try {
        await this.context.database.connection.runInTransactionAsync(async transaction =>
          this.removeFilesExcept(chatId, (await this.findAsync(chatId, transaction))?.attachments ?? []));
      }
      catch (error) {
        this.log.write(Resources.formatDraftNotRead(chatId, Resources.formatFailureReason(error)));
      }
    try {
      const files = this.attachments.listSent();
      const named = new Set((await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectAttachmentPaths, [], MessageReach.all)))
        .map(t => basename(t.readString(Resources.pathColumn))));
      if ([...named].some(t => String.isNullOrWhitespace(t)))
        this.log.write(Resources.formatSentFilesNotSwept(Resources.sentPathBlank));
      else
        this.attachments.removeSent(files.filter(t => !named.has(basename(t))));
    }
    catch (error) {
      this.log.write(Resources.formatSentFilesNotSwept(Resources.formatFailureReason(error)));
    }
  }

  private removeFilesExcept(chatId: string, keep: readonly MessageAttachment[]): boolean {
    try {
      this.attachments.removeDraftFiles(chatId, keep);
      return true;
    }
    catch (error) {
      this.log.write(Resources.formatDraftFilesNotRemoved(chatId, Resources.formatFailureReason(error)));
      return false;
    }
  }

  private async findAsync(chatId: string, transaction?: SqlTransaction): Promise<Draft | null> {
    const json = (await this.selectAsync(chatId, transaction))?.readNullableString(Resources.jsonColumn) ?? null;
    return Object.isNull(json) ? null : Draft.fromJson(JsonReader.parse(json).toJson());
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
      throw new ServiceException(ErrorCode.NotFound, Resources.formatChatNotFound(chatId), [chatId]);
  }
}
