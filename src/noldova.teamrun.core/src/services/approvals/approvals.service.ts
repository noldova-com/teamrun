/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { type Approval, type ApprovalContentReadParams, ApprovalStatus, type ChatIdParams, ContentClip, ContentRange, ErrorCode, Resources as ProtocolResources }
  from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { ArchivedChats } from "../chats/archived-chats.js";
import type { DatabaseContext } from "../database-context.js";

export class ApprovalsService implements IApprovalsService {
  private readonly context: DatabaseContext;
  private readonly archived: ArchivedChats;

  public constructor(context: DatabaseContext) {
    this.context = context;
    this.archived = new ArchivedChats(context);
  }

  public async listAsync(params: ChatIdParams, afterId: string | null = null, messageId: string | null = null): Promise<readonly Approval[]> {
    const query = Object.isNull(messageId)
      ? new SqlQuery(Resources.selectListedApprovalsByChat, [params.chatId, afterId ?? String.empty])
      : new SqlQuery(Resources.selectApprovalsByReply, [messageId, params.chatId, afterId ?? String.empty]);
    return this.context.messageTable.reader.readApprovals(await this.context.database.connection.queryAsync(query));
  }

  public async listPendingAllAsync(transaction?: SqlTransaction, afterId: string | null = null): Promise<readonly Approval[]> {
    return this.context.messageTable.reader.readApprovals(
      await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectAllPendingApprovals, [afterId ?? String.empty])));
  }

  public async listUnsentAnswersAsync(transaction?: SqlTransaction): Promise<readonly Approval[]> {
    return this.context.messageTable.reader.readApprovals(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectUnsentAnswers)));
  }

  public async findAsync(approvalId: string, transaction?: SqlTransaction): Promise<Approval | null> {
    const [record] = await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(Resources.selectApprovalById, [approvalId]));
    if (Object.isUndefined(record))
      return null;

    return this.context.messageTable.reader.readApproval(record);
  }

  public async readContentAsync(params: ApprovalContentReadParams): Promise<readonly ContentRange[]> {
    const approval = await this.findAsync(params.approvalId);
    if (Object.isNull(approval))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatApprovalNotFound(params.approvalId), [params.approvalId]);
    const stored = approval.toJson();
    const ranges: ContentRange[] = [];
    let left = ProtocolResources.contentRangeLength;
    for (const path of params.paths) {
      if (left === 0)
        break;
      const value = new ContentClip(path, 0).valueIn(stored);
      if (!Object.isString(value))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatApprovalContentNotFound(params.approvalId, path), [params.approvalId]);
      const offset = ranges.length === 0 ? params.offset : 0;
      const next = Math.min(value.length, offset + left);
      const text = value.slice(offset, next);
      ranges.push(new ContentRange(text, next, next >= value.length));
      left -= text.length;
    }
    return ranges;
  }

  public async listPendingAsync(messageId: string, transaction?: SqlTransaction): Promise<readonly Approval[]> {
    return this.queryAsync(Resources.selectPendingApprovalsByMessage, messageId, transaction);
  }

  public async insertAsync(approval: Approval, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction)) {
      await this.context.database.connection.runInTransactionAsync(t => this.insertAsync(approval, t));
      return;
    }
    const json = JSON.stringify(approval.toJson());
    const parameters = [approval.id, approval.messageId, approval.messageId, approval.status, json, approval.createdAt, approval.createdAt];
    await this.context.messageTable.executeAsync(new MessageQuery(Resources.insertApproval, parameters, MessageReach.none), transaction);
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Approval, approval.id, ChangeOperation.Insert,
      ApprovalsService.recordedOf(approval), transaction);
    await this.archived.takeBackOfReplyAsync(approval.messageId, transaction);
  }

  public async updateAsync(approval: Approval, transaction?: SqlTransaction): Promise<void> {
    if (Object.isUndefined(transaction)) {
      await this.context.database.connection.runInTransactionAsync(t => this.updateAsync(approval, t));
      return;
    }
    const json = JSON.stringify(approval.toJson());
    await transaction.executeAsync(new SqlQuery(Resources.updateApproval, [approval.status, json, new Date().toISOString(), approval.id]));
    await this.context.database.changeFeed.appendAsync(ChangeEntity.Approval, approval.id, ChangeOperation.Update,
      ApprovalsService.recordedOf(approval), transaction);
  }

  public async updatePendingAsync(approval: Approval): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const stored = await this.findAsync(approval.id, transaction);
      if (stored?.status !== ApprovalStatus.Pending)
        return false;
      await this.updateAsync(approval, transaction);
      return true;
    });
  }

  private static recordedOf(approval: Approval): string {
    return JSON.stringify(approval.withoutTypedText().toJson());
  }

  private async queryAsync(statement: string, parameter: string, transaction?: SqlTransaction): Promise<readonly Approval[]> {
    return this.context.messageTable.reader.readApprovals(await (transaction ?? this.context.database.connection).queryAsync(new SqlQuery(statement, [parameter])));
  }
}
