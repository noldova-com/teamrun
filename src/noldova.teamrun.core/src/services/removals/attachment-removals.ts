/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import type { ILog } from "../../interfaces/i-log.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { AttachmentStore } from "../engine/attachment-store.js";
import { AttachmentNames } from "./attachment-names.js";

export class AttachmentRemovals {
  private readonly context: DatabaseContext;
  private readonly attachments: AttachmentStore;
  private readonly log: ILog | null;

  public constructor(context: DatabaseContext, attachments: AttachmentStore, log: ILog | null) {
    this.context = context;
    this.attachments = attachments;
    this.log = log;
  }

  public async finishAsync(names: readonly string[], describe: (error: unknown) => string): Promise<void> {
    const failures: unknown[] = [];
    try {
      if (names.length > 0)
        await this.context.database.connection.runInTransactionAsync(async transaction => {
          const used = await this.usedAsync(names, transaction);
          const settled = names.filter(t => used.has(t) || this.tryRemove(t, failures));
          await this.context.owedRemovals.settleAsync(OwedRemovalKind.Attachment, settled, transaction);
        });
    }
    catch (error) {
      failures.push(error);
    }
    if (failures.length > 0)
      this.log?.write(describe(failures[0]));
  }

  public async finishOwedAsync(): Promise<void> {
    const describe = (error: unknown): string => Resources.formatOwedFilesNotRemoved(Resources.formatFailureReason(error));
    try {
      await this.finishAsync((await this.context.owedRemovals.listAsync(OwedRemovalKind.Attachment)).map(t => t.name), describe);
    }
    catch (error) {
      this.log?.write(describe(error));
    }
  }

  private async usedAsync(names: readonly string[], transaction: SqlTransaction): Promise<ReadonlySet<string>> {
    const used: string[] = [];
    const chatIds = JSON.stringify([...new Set(names.flatMap(t => t.split(Resources.attachmentNameSeparator).slice(1, 2)))]);
    if (names.some(t => !t.includes(Resources.attachmentNameSeparator)))
      used.push(...AttachmentNames.sent((await this.context.messageTable
        .queryAsync(new MessageQuery(Resources.selectAttachmentPaths, [], MessageReach.none), transaction)).map(t => t.readString(Resources.pathColumn))));
    for (const draft of await transaction.queryAsync(new SqlQuery(Resources.selectDraftPaths, [chatIds])))
      used.push(...AttachmentNames.draft(draft.readString(Resources.chatIdColumn), [draft.readString(Resources.pathColumn)]));
    for (const waiting of await transaction.queryAsync(new SqlQuery(Resources.selectWaitingPaths, [chatIds])))
      used.push(...AttachmentNames.waiting(waiting.readString(Resources.chatIdColumn), waiting.readString(Resources.idColumn),
        [waiting.readString(Resources.pathColumn)]));
    return new Set(used.flatMap(t => AttachmentNames.withFolders(t)));
  }

  private tryRemove(name: string, failures: unknown[]): boolean {
    try {
      this.attachments.remove(name);
      return true;
    }
    catch (error) {
      failures.push(error);
      return false;
    }
  }
}
