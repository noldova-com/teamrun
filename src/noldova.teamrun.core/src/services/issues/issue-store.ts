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
import type { IssuesSettleParams, PullRequestsMatchParams, PullRequestTextParams, TeammateIssue } from "@noldova/teamrun.protocol";

import { IssueMention } from "../../models/issue-mention.js";
import { IssueName } from "../../models/issue-name.js";
import { IssueWork } from "../../models/issue-work.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { IssueNameReader } from "./issue-name.reader.js";
import { TeammateIssues } from "./teammate-issues.js";

export class IssueStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(): Promise<readonly TeammateIssue[]> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => TeammateIssues.listOf(await this.listMentionsAsync(transaction),
      [...await this.listBranchWorkAsync(transaction), ...await this.listPullRequestWorkAsync(transaction)], await this.listSettledAsync(transaction)));
  }

  public async nameAsync(teammateId: string, names: readonly IssueName[], namedAt: string): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      let count = 0;
      for (const { repository, number } of names)
        count += await transaction.executeAsync(new SqlQuery(Resources.nameIssue, [teammateId, repository, number, namedAt, teammateId]));
      return count > 0;
    });
  }

  public async listUnreadTextsAsync(params: PullRequestsMatchParams, transaction: SqlTransaction): Promise<readonly string[]> {
    const commits = new Map(params.pullRequests.map(t => [t.head.url, t.commitIds]));
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPullRequestTexts, [JSON.stringify([...commits.keys()])])))
      .filter(t => commits.get(t.readString(Resources.urlColumn))?.includes(t.readNullableString(Resources.commitIdColumn) ?? String.empty) !== true)
      .map(t => t.readString(Resources.urlColumn));
  }

  public async saveTextAsync(params: PullRequestTextParams, readAt: string): Promise<void> {
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.savePullRequestText,
      [params.url, params.commitId, JSON.stringify(IssueNameReader.numbersOf(params.text, params.path)), readAt]));
  }

  public async settleAsync(params: IssuesSettleParams, settledAt: string): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      for (const number of params.numbers)
        await transaction.executeAsync(new SqlQuery(Resources.settleIssue, [IssueWork.keyOf(params.host, params.path, number), settledAt]));
    });
  }

  public async removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammateIssueNames, [teammateId]));
  }

  private async listMentionsAsync(transaction: SqlTransaction): Promise<readonly IssueMention[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectIssueNames))).map(t => new IssueMention(t.readString(Resources.teammateIdColumn),
      new IssueName(t.readString(Resources.repositoryColumn), t.readInteger(Resources.numberColumn)), t.readString(Resources.namedAtColumn)));
  }

  private async listBranchWorkAsync(transaction: SqlTransaction): Promise<readonly IssueWork[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectTeammateBranches))).flatMap(t =>
      IssueNameReader.numbersIn(t.readString(Resources.branchColumn)).map(number => new IssueWork(t.readString(Resources.teammateIdColumn),
        t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), number, t.readString(Resources.namedAtColumn))));
  }

  private async listPullRequestWorkAsync(transaction: SqlTransaction): Promise<readonly IssueWork[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPullRequestIssues))).flatMap(t =>
      JsonReader.parse(t.readString(Resources.jsonColumn)).readNumberArray(Resources.numbersColumn).map(number => new IssueWork(
        t.readString(Resources.teammateIdColumn), t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), number,
        t.readString(Resources.namedAtColumn))));
  }

  private async listSettledAsync(transaction: SqlTransaction): Promise<ReadonlyMap<string, string>> {
    return new Map((await transaction.queryAsync(new SqlQuery(Resources.selectSettledIssues))).map(t =>
      [t.readString(Resources.issueColumn), t.readString(Resources.settledAtColumn)]));
  }
}
