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
import { type PullRequestsMatchParams, type PullRequestTextParams, type TeammateIssue, type TeammateIssueList, UnreadCommits } from "@noldova/teamrun.protocol";

import type { IssueAddress } from "../../models/issue-address.js";
import { IssueDecision } from "../../models/issue-decision.js";
import { IssueMention } from "../../models/issue-mention.js";
import { IssueName } from "../../models/issue-name.js";
import { IssueWork } from "../../models/issue-work.js";
import { UnreadPush } from "../../models/unread-push.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { IssueNameReader } from "./issue-name.reader.js";
import { TeammateIssues } from "./teammate-issues.js";

export class IssueStore {
  private readonly context: DatabaseContext;
  private unread: ReadonlySet<string> = new Set();

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async listAsync(): Promise<readonly TeammateIssue[]> {
    return await this.context.database.connection.runInTransactionAsync(async transaction =>
      await this.listUnsettledAsync(await this.listSettledAsync(transaction), transaction));
  }

  public async nameAsync(teammateId: string, names: readonly IssueName[], namedAt: string): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      let count = 0;
      for (const { host, repository, number } of names)
        count += await transaction.executeAsync(new SqlQuery(Resources.nameIssue, [teammateId, host, repository, number, namedAt, teammateId]));
      return count > 0;
    });
  }

  public async listUnreadTextsAsync(params: PullRequestsMatchParams, now: number, transaction: SqlTransaction): Promise<readonly string[]> {
    const commits = new Map(params.pullRequests.map(t => [t.head.url, t.commitIds]));
    const since = new Date(now - Resources.pullRequestTextAge).toISOString();
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPullRequestTexts, [JSON.stringify([...commits.keys()])])))
      .filter(t => commits.get(t.readString(Resources.urlColumn))?.includes(t.readNullableString(Resources.commitIdColumn) ?? String.empty) !== true
        || t.readString(Resources.checkedAtColumn) <= since)
      .map(t => t.readString(Resources.urlColumn));
  }

  public async saveTextAsync(params: PullRequestTextParams, readAt: string): Promise<boolean> {
    const numbers = JSON.stringify(IssueNameReader.numbersOf(params.text, params.host, params.path));
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (await transaction.executeAsync(new SqlQuery(Resources.checkPullRequestText, [readAt, params.url, params.commitId, numbers])) > 0)
        return false;
      return await transaction.executeAsync(new SqlQuery(Resources.savePullRequestText,
        [params.url, params.commitId, numbers, readAt, readAt, params.url])) > 0;
    });
  }

  public async listUnreadCommitsAsync(now: number): Promise<readonly UnreadCommits[]> {
    const commits = (await this.listUnreadPushesAsync(now)).filter(t => this.unread.has(t.id)).map(t => new UnreadCommits(t.teammateId, t.host, t.path, t.folder));
    return [...new Map(commits.map(t => [JSON.stringify(t.toJson()), t])).values()];
  }

  public noteReadPushes(listed: readonly UnreadPush[], tried: readonly string[], unread: readonly string[]): boolean {
    const before = this.unread;
    const others = new Set(tried);
    this.unread = new Set([...listed.map(t => t.id).filter(t => before.has(t) && !others.has(t)), ...unread]);
    return this.unread.size !== before.size || unread.some(t => !before.has(t));
  }

  public async listUnreadPushesAsync(now: number): Promise<readonly UnreadPush[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectUnreadPushes,
      [new Date(now - Resources.unreadCommitsLimit).toISOString()]))).map(t => new UnreadPush(t.readString(Resources.idColumn),
      t.readString(Resources.teammateIdColumn), t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), t.readString(Resources.remoteColumn),
      t.readString(Resources.branchColumn), t.readString(Resources.commitIdColumn), IssueStore.commitOf(t.readString(Resources.previousCommitIdColumn)),
      t.readString(Resources.folderColumn)));
  }

  public async savePushTextAsync(push: UnreadPush, messages: readonly string[]): Promise<boolean> {
    const numbers = [...new Set(messages.flatMap(t => IssueNameReader.numbersOf(t, push.host, push.path)))];
    await this.context.database.connection.executeAsync(new SqlQuery(Resources.savePushText, [JSON.stringify(numbers), push.id]));
    return numbers.length > 0;
  }

  public async giveAsync(address: IssueAddress, teammateId: string, decidedAt: string): Promise<boolean> {
    return await this.context.database.connection.runInTransactionAsync(async transaction =>
      await IssueStore.decideAsync(address, teammateId, true, decidedAt, transaction));
  }

  public async takeAsync(address: IssueAddress, decidedAt: string): Promise<boolean> {
    const key = IssueWork.keyOf(address.host, address.path, address.number);
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      const held = (await this.listUnsettledAsync(await this.listSettledAsync(transaction), transaction))
        .find(t => IssueWork.keyOf(t.host, t.path, t.number) === key);
      return !Object.isUndefined(held) && await IssueStore.decideAsync(address, held.teammateId, false, decidedAt, transaction);
    });
  }

  public async settleAsync(params: TeammateIssueList): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      const keys = await this.listKeysAsync(transaction);
      for (const { host, path, number, newestAt } of params.issues.filter(t => keys.includes(IssueWork.keyOf(t.host, t.path, t.number))))
        await transaction.executeAsync(new SqlQuery(Resources.settleIssue, [IssueWork.keyOf(host, path, number), newestAt]));
    });
  }

  public async removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammateIssueNames, [teammateId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammateIssueDecisions, [teammateId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteUnusedPullRequestTexts));
    await transaction.executeAsync(new SqlQuery(Resources.deleteOtherSettledIssues, [JSON.stringify(await this.listKeysAsync(transaction))]));
  }

  private async listKeysAsync(transaction: SqlTransaction): Promise<readonly string[]> {
    return (await this.listUnsettledAsync(new Map<string, string>(), transaction)).map(t => IssueWork.keyOf(t.host, t.path, t.number));
  }

  private async listUnsettledAsync(settled: ReadonlyMap<string, string>, transaction: SqlTransaction): Promise<readonly TeammateIssue[]> {
    return TeammateIssues.listOf(await this.listMentionsAsync(transaction),
      [...await this.listBranchWorkAsync(transaction), ...await this.listTextWorkAsync(Resources.selectPullRequestIssues, transaction),
        ...await this.listTextWorkAsync(Resources.selectPushTextIssues, transaction)], settled, await this.listDecisionsAsync(transaction));
  }

  private async listMentionsAsync(transaction: SqlTransaction): Promise<readonly IssueMention[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectIssueNames))).map(t => new IssueMention(t.readString(Resources.teammateIdColumn),
      new IssueName(t.readString(Resources.hostColumn), t.readString(Resources.repositoryColumn), t.readInteger(Resources.numberColumn)),
      t.readString(Resources.namedAtColumn)));
  }

  private async listBranchWorkAsync(transaction: SqlTransaction): Promise<readonly IssueWork[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectTeammateBranches))).flatMap(t =>
      IssueNameReader.numbersIn(t.readString(Resources.branchColumn)).map(number => new IssueWork(t.readString(Resources.teammateIdColumn),
        t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), number, t.readString(Resources.namedAtColumn))));
  }

  private async listTextWorkAsync(query: string, transaction: SqlTransaction): Promise<readonly IssueWork[]> {
    return (await transaction.queryAsync(new SqlQuery(query))).flatMap(t =>
      JsonReader.parse(t.readString(Resources.jsonColumn)).readNumberArray(Resources.numbersColumn).map(number => new IssueWork(
        t.readString(Resources.teammateIdColumn), t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), number,
        t.readString(Resources.namedAtColumn))));
  }

  private async listSettledAsync(transaction: SqlTransaction): Promise<ReadonlyMap<string, string>> {
    return new Map((await transaction.queryAsync(new SqlQuery(Resources.selectSettledIssues))).map(t =>
      [t.readString(Resources.issueColumn), t.readString(Resources.settledAtColumn)]));
  }

  private async listDecisionsAsync(transaction: SqlTransaction): Promise<readonly IssueDecision[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectIssueDecisions))).map(t => new IssueDecision(new IssueWork(
      t.readString(Resources.teammateIdColumn), t.readString(Resources.hostColumn), t.readString(Resources.pathColumn), t.readInteger(Resources.numberColumn),
      t.readString(Resources.decidedAtColumn)), t.readInteger(Resources.isGivenColumn) === 1));
  }

  private static async decideAsync(address: IssueAddress, teammateId: string, isGiven: boolean, decidedAt: string, transaction: SqlTransaction): Promise<boolean> {
    const { host, path, number } = address;
    return await transaction.executeAsync(new SqlQuery(Resources.decideIssue,
      [IssueWork.keyOf(host, path, number), host, path, number, isGiven ? 1 : 0, decidedAt, teammateId])) > 0;
  }

  private static commitOf(id: string): string | null {
    return Resources.noCommitPattern.test(id) ? null : id;
  }
}
