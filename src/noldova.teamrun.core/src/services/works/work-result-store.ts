/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { type PullRequestEndParams, type WorkCheck, WorkCheckState, WorkOutcome, WorkResult } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class WorkResultStore {
  private readonly context: DatabaseContext;
  private readonly listeners: Set<(chatId: string) => void> = new Set();

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public onChanged(listener: (chatId: string) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  public noteChanged(chatId: string): void {
    for (const listener of [...this.listeners])
      listener(chatId);
  }

  public async listAsync(since: string, transaction: SqlTransaction): Promise<readonly WorkResult[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectWorkResults, [since])))
      .map(t => WorkResult.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async keepCheckAsync(check: WorkCheck, transaction: SqlTransaction): Promise<boolean> {
    const isRemoved = await this.removeCheckAsync(check.messageId, transaction);
    if (check.state !== WorkCheckState.Done && check.state !== WorkCheckState.Failed)
      return isRemoved;
    const outcome = check.state === WorkCheckState.Done ? WorkOutcome.Checked : WorkOutcome.CheckFailed;
    await transaction.executeAsync(new SqlQuery(Resources.insertCheckResult, [Resources.formatCheckResultId(check.messageId, check.at), check.chatId,
      check.messageId, check.checkerId, outcome, check.points.length, check.what.length > 0 ? check.what : check.step, check.at]));
    return true;
  }

  public async removeCheckAsync(messageId: string, transaction: SqlTransaction): Promise<boolean> {
    return await transaction.executeAsync(new SqlQuery(Resources.deleteCheckResult, [messageId])) > 0;
  }

  public async addMergeAsync(end: PullRequestEndParams, mergedAt: string, transaction: SqlTransaction): Promise<string | null> {
    if (await transaction.executeAsync(new SqlQuery(Resources.insertMergeResult, [WorkOutcome.Merged, end.title, mergedAt, end.url])) === 0)
      return null;
    const [record] = await transaction.queryAsync(new SqlQuery(Resources.selectResultChat, [end.url]));
    return record?.readString(Resources.chatIdColumn) ?? null;
  }

  public async isShownInAsync(chatId: string): Promise<boolean> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectShownResults, [chatId]))).length > 0;
  }

  public async hideInAsync(chatId: string, now: string, transaction: SqlTransaction): Promise<boolean> {
    return await transaction.executeAsync(new SqlQuery(Resources.hideResultsInChat, [now, chatId])) > 0;
  }

  public async clearAsync(ids: readonly string[], now: string, transaction: SqlTransaction): Promise<boolean> {
    return await transaction.executeAsync(new SqlQuery(Resources.clearResults, [now, JSON.stringify(ids)])) > 0;
  }

  public async pruneAsync(now: number, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteOldResults,
      [new Date(now - Resources.workListedTime).toISOString(), Resources.worksListed]));
  }
}
