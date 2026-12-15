/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { CreatedPullRequest, PullRequestHead, type PullRequestsMatchParams, PushedRepository, TeammatePullRequest } from "@noldova/teamrun.protocol";
import { JsonReader } from "@noldova/context.json";

import type { BranchPush } from "../../models/branch-push.js";
import { PushClaim } from "../../models/push-claim.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class BranchPushStore {
  private readonly context: DatabaseContext;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async addAsync(push: BranchPush, transaction: SqlTransaction): Promise<PushClaim | null> {
    const key = [push.gitFolder, push.host, push.path, push.branch, push.commitId, push.pushedAt];
    const others = (await transaction.queryAsync(new SqlQuery(Resources.selectSamePushes, key))).filter(t => t.readString(Resources.idColumn) !== push.id);
    if (!push.isHome && others.some(t => t.readInteger(Resources.isHomeColumn) === 1))
      return null;
    if (await transaction.executeAsync(new SqlQuery(Resources.insertBranchPush, [push.id, push.chatId, push.teammateId, push.host, push.path, push.branch,
      push.commitId, push.gitFolder, push.folder, push.pushedAt, push.isHome ? 1 : 0, push.chatId, push.teammateId, push.teammateId])) === 0)
      return null;
    const released: CreatedPullRequest[] = [];
    if (push.isHome) {
      await transaction.executeAsync(new SqlQuery(Resources.deleteOtherPushes, key));
      for (const other of others) {
        released.push(...await BranchPushStore.releaseAsync(push, other.readNullableString(Resources.chatIdColumn), transaction));
        await transaction.executeAsync(new SqlQuery(Resources.deleteLostTeammatePullRequests,
          [other.readNullableString(Resources.teammateIdColumn), push.host, push.path, push.branch]));
      }
    }
    return new PushClaim(push, released);
  }

  public async listRepositoriesAsync(): Promise<readonly PushedRepository[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectPushedRepositories)))
      .map(t => new PushedRepository(t.readString(Resources.hostColumn), t.readString(Resources.pathColumn)));
  }

  public async matchAsync(found: PullRequestsMatchParams, createdAt: string, transaction: SqlTransaction): Promise<readonly CreatedPullRequest[]> {
    const created: CreatedPullRequest[] = [];
    const heads = Map.groupBy(found.pullRequests, t => t.branch);
    for (const push of await transaction.queryAsync(new SqlQuery(Resources.selectBranchPushers, [found.host, found.path]))) {
      const chatId = push.readNullableString(Resources.chatIdColumn);
      const teammateId = push.readNullableString(Resources.teammateIdColumn);
      for (const head of heads.get(push.readString(Resources.branchColumn)) ?? []) {
        if (!Object.isNull(teammateId))
          await this.giveAsync(new TeammatePullRequest(teammateId, found.host, found.path, head, createdAt), true, transaction);
        if (Object.isNull(chatId))
          continue;
        const pullRequest = new CreatedPullRequest(chatId, found.host, found.path, head.number, head.branch, head.url, createdAt);
        if (await transaction.executeAsync(new SqlQuery(Resources.insertCreatedPullRequest,
          [chatId, head.url, JSON.stringify(pullRequest.toJson()), createdAt, 1])) > 0)
          created.push(pullRequest);
      }
    }
    return created;
  }

  public async listBranchesAsync(host: string, path: string, transaction: SqlTransaction): Promise<readonly string[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPushedBranches, [host, path]))).map(t => t.readString(Resources.branchColumn));
  }

  public async giveCreatedAsync(chatId: string, teammateId: string, from: string, to: string, transaction: SqlTransaction): Promise<void> {
    for (const record of await transaction.queryAsync(new SqlQuery(Resources.selectPullRequestsCreatedWithin, [chatId, from, to]))) {
      const created = CreatedPullRequest.fromReader(JsonReader.parse(record.readString(Resources.jsonColumn)));
      await this.giveAsync(new TeammatePullRequest(teammateId, created.host, created.path, new PullRequestHead(created.number, created.branch, created.url),
        created.createdAt), false, transaction);
    }
  }

  public async listOfTeammateAsync(teammateId: string): Promise<readonly TeammatePullRequest[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectTeammatePullRequests, [teammateId])))
      .map(t => TeammatePullRequest.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async removeChatAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.releaseChatPushes, [chatId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteChatPushes, [chatId]));
  }

  public async removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammatePushes, [teammateId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammatePullRequests, [teammateId]));
  }

  private async giveAsync(pullRequest: TeammatePullRequest, isMatched: boolean, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.insertTeammatePullRequest,
      [pullRequest.teammateId, pullRequest.url, JSON.stringify(pullRequest.toJson()), pullRequest.createdAt, isMatched ? 1 : 0, pullRequest.teammateId]));
  }

  private static async releaseAsync(push: BranchPush, chatId: string | null, transaction: SqlTransaction): Promise<readonly CreatedPullRequest[]> {
    const lost = (await transaction.queryAsync(new SqlQuery(Resources.selectLostChatPullRequests, [chatId, push.host, push.path, push.branch])))
      .map(t => CreatedPullRequest.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
    for (const pullRequest of lost)
      await transaction.executeAsync(new SqlQuery(Resources.deleteCreatedPullRequest, [pullRequest.chatId, pullRequest.url]));
    return lost;
  }
}
