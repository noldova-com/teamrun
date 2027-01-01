/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import {
  CreatedPullRequest, MissingPullRequests, type PullRequestEndParams, PullRequestHead, type PullRequestsMatchParams, type PullRequestsOpenParams,
  PushedRepository,
  TeammatePullRequest
} from "@noldova/teamrun.protocol";
import { JsonReader } from "@noldova/context.json";

import type { BranchPush } from "../../models/branch-push.js";
import { PullRequestClaims } from "../../models/pull-request-claims.js";
import { PullRequestEnding } from "../../models/pull-request-ending.js";
import { PullRequestSightings } from "../../models/pull-request-sightings.js";
import { PushClaim } from "../../models/push-claim.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class BranchPushStore {
  private readonly context: DatabaseContext;
  private readonly unread: Map<string, ReadonlySet<string>> = new Map();
  private readonly lookUps: Map<string, number> = new Map();
  private readonly sighted: Map<string, number> = new Map();
  private sightings: number = 0;

  public constructor(context: DatabaseContext) {
    this.context = context;
  }

  public async addAsync(push: BranchPush, transaction: SqlTransaction): Promise<PushClaim | null> {
    const key = [push.gitFolder, push.host, push.path, push.branch, push.commitId, push.pushedAt];
    const others = (await transaction.queryAsync(new SqlQuery(Resources.selectSamePushes, key))).filter(t => t.readString(Resources.idColumn) !== push.id);
    if (!push.isHome && others.some(t => t.readInteger(Resources.isHomeColumn) === 1))
      return null;
    if (await transaction.executeAsync(new SqlQuery(Resources.insertBranchPush, [push.id, push.chatId, push.teammateId, push.host, push.path, push.branch,
      push.commitId, push.gitFolder, push.folder, push.pushedAt, push.isHome ? 1 : 0, push.previousCommitId,
      push.chatId, push.teammateId, push.teammateId])) === 0)
      return null;
    if (push.isHome)
      await transaction.executeAsync(new SqlQuery(Resources.deleteOtherPushes, key));
    const isShared = others.some(t => t.readInteger(Resources.isHomeColumn) === (push.isHome ? 1 : 0)
      && (Object.isNull(push.teammateId) || t.readNullableString(Resources.teammateIdColumn) !== push.teammateId));
    if (isShared)
      await transaction.executeAsync(new SqlQuery(Resources.sharePushes, key));
    const released: CreatedPullRequest[] = [];
    for (const other of push.isHome || isShared ? others : []) {
      released.push(...await BranchPushStore.releaseAsync(push, other.readNullableString(Resources.chatIdColumn), transaction));
      await transaction.executeAsync(new SqlQuery(Resources.deleteLostTeammatePullRequests,
        [other.readNullableString(Resources.teammateIdColumn), push.host, push.path, push.branch]));
    }
    return new PushClaim(push, released);
  }

  public async listRepositoriesAsync(): Promise<readonly PushedRepository[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectPushedRepositories)))
      .map(t => new PushedRepository(t.readString(Resources.hostColumn), t.readString(Resources.pathColumn)));
  }

  public async matchAsync(found: PullRequestsMatchParams, createdAt: string, transaction: SqlTransaction): Promise<PullRequestClaims> {
    const created: CreatedPullRequest[] = [];
    const undecided: string[] = [];
    let isGiven = false;
    const pushed = Map.groupBy(await transaction.queryAsync(new SqlQuery(Resources.selectBranchPushers, [found.host, found.pushedPath])),
      t => t.readString(Resources.branchColumn));
    for (const pullRequest of found.pullRequests) {
      const branch = found.pushedBranchOf(pullRequest);
      const pushes = pushed.get(branch) ?? [];
      const giving = pushes.filter(t => pullRequest.commitIds.includes(t.readString(Resources.commitIdColumn)));
      for (const push of giving)
        await transaction.executeAsync(new SqlQuery(Resources.insertPullRequestPush, [pullRequest.head.url, push.readString(Resources.idColumn)]));
      const given = new Map(giving.map(t => [BranchPushStore.pusherOf(t), t]));
      for (const push of given.values()) {
        isGiven = await this.givePushedAsync(push, found, pullRequest.head, createdAt, transaction) || isGiven;
        created.push(...await BranchPushStore.addCreatedAsync(push, found, pullRequest.head, createdAt, transaction));
      }
      if (!pullRequest.isWhole && giving.length < pushes.length && (await transaction.queryAsync(new SqlQuery(Resources.selectUntiedPush,
        [found.host, found.pushedPath, branch, pullRequest.head.url]))).length > 0)
        undecided.push(pullRequest.head.url);
    }
    return new PullRequestClaims(created, undecided, isGiven, await this.context.issues.listUnreadTextsAsync(found, Date.now(), transaction));
  }

  public async noteOpenAsync({ host, path, numbers, isWhole, lookedUp }: PullRequestsOpenParams, now: number,
    transaction: SqlTransaction): Promise<PullRequestSightings> {
    const open = JSON.stringify(numbers);
    const reopened = new Set((await transaction.queryAsync(new SqlQuery(Resources.openCreatedPullRequests, [host, path, open])))
      .map(t => t.readInteger(Resources.numberColumn)));
    for (const number of numbers) {
      const key = BranchPushStore.keyOf(host, path, number);
      if (isWhole || reopened.has(number))
        this.lookUps.delete(key);
      if (this.sighted.has(key))
        this.sighted.set(key, ++this.sightings);
    }
    for (const number of lookedUp)
      this.lookUps.set(BranchPushStore.keyOf(host, path, number), now + Resources.pullRequestLookUpInterval);
    const left = isWhole ? (await transaction.queryAsync(new SqlQuery(Resources.selectLeftPullRequests, [host, path, open])))
      .map(t => CreatedPullRequest.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn)))) : [];
    const waiting = left.map(t => this.lookUps.get(BranchPushStore.keyOf(host, path, t.number)) ?? now).filter(t => t > now);
    const due = left.filter(t => (this.lookUps.get(BranchPushStore.keyOf(host, path, t.number)) ?? now) <= now);
    for (const key of due.map(t => BranchPushStore.keyOf(host, path, t.number)).filter(t => !this.sighted.has(t)))
      this.sighted.set(key, this.sightings);
    return new PullRequestSightings(new MissingPullRequests(due, waiting.length === 0 ? null : new Date(Math.min(...waiting)).toISOString(), this.sightings),
      reopened.size > 0);
  }

  public async endAsync(end: PullRequestEndParams, transaction: SqlTransaction): Promise<PullRequestEnding> {
    const [row] = await transaction.queryAsync(new SqlQuery(Resources.selectOpenPullRequest, [end.url]));
    if (Object.isUndefined(row))
      return new PullRequestEnding(null, null);
    const { host, path, number } = CreatedPullRequest.fromReader(JsonReader.parse(row.readString(Resources.jsonColumn)));
    const sighted = this.sighted.get(BranchPushStore.keyOf(host, path, number));
    if (Object.isNull(end.mergedAt) && !Object.isNull(end.sightings) && !Object.isUndefined(sighted) && sighted > end.sightings)
      return new PullRequestEnding(null, new PushedRepository(host, path));
    await transaction.executeAsync(new SqlQuery(Resources.endCreatedPullRequest, [end.url]));
    return new PullRequestEnding(Object.isNull(end.mergedAt) ? null : await this.context.workResults.addMergeAsync(end, end.mergedAt, transaction), null);
  }

  public async listBranchesAsync(host: string, path: string, transaction: SqlTransaction): Promise<readonly string[]> {
    return (await transaction.queryAsync(new SqlQuery(Resources.selectPushedBranches, [host, path]))).map(t => t.readString(Resources.branchColumn));
  }

  public async giveCreatedAsync(teammateId: string, created: CreatedPullRequest, transaction: SqlTransaction): Promise<void> {
    await this.giveAsync(new TeammatePullRequest(teammateId, created.host, created.path, new PullRequestHead(created.number, created.branch, created.url),
      created.createdAt), false, transaction);
  }

  public async listOfTeammateAsync(teammateId: string): Promise<readonly TeammatePullRequest[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectTeammatePullRequests, [teammateId])))
      .map(t => TeammatePullRequest.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
  }

  public async listRepositoriesOfTeammateAsync(teammateId: string): Promise<readonly PushedRepository[]> {
    return (await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectTeammateRepositories, [teammateId])))
      .map(t => new PushedRepository(t.readString(Resources.hostColumn), t.readString(Resources.pathColumn)));
  }

  public unreadFoldersOf(teammateId: string): readonly string[] {
    return [...this.unread.get(teammateId) ?? []];
  }

  public noteRead(teammateId: string, folders: readonly string[], unread: readonly string[]): boolean {
    const before = this.unreadFoldersOf(teammateId);
    const after = new Set([...before.filter(t => !folders.includes(t)), ...unread]);
    this.unread.set(teammateId, after);
    return after.size !== before.length || before.some(t => !after.has(t));
  }

  public async removeChatAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.releaseChatPushes, [chatId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteChatPushes, [chatId]));
  }

  public async removeTeammateAsync(teammateId: string, transaction: SqlTransaction): Promise<void> {
    this.unread.delete(teammateId);
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammatePushes, [teammateId]));
    await transaction.executeAsync(new SqlQuery(Resources.deleteTeammatePullRequests, [teammateId]));
  }

  private async givePushedAsync(push: DataRecord, found: PullRequestsMatchParams, head: PullRequestHead, createdAt: string,
    transaction: SqlTransaction): Promise<boolean> {
    const teammateId = push.readNullableString(Resources.teammateIdColumn);
    return !Object.isNull(teammateId)
      && await this.giveAsync(new TeammatePullRequest(teammateId, found.host, found.path, head, createdAt), true, transaction);
  }

  private async giveAsync(pullRequest: TeammatePullRequest, isMatched: boolean, transaction: SqlTransaction): Promise<boolean> {
    return await transaction.executeAsync(new SqlQuery(Resources.insertTeammatePullRequest,
      [pullRequest.teammateId, pullRequest.url, JSON.stringify(pullRequest.toJson()), pullRequest.createdAt, isMatched ? 1 : 0, pullRequest.teammateId])) > 0;
  }

  private static keyOf(host: string, path: string, number: number): string {
    return JSON.stringify([host, path, number]);
  }

  private static async addCreatedAsync(push: DataRecord, found: PullRequestsMatchParams, head: PullRequestHead, createdAt: string,
    transaction: SqlTransaction): Promise<readonly CreatedPullRequest[]> {
    const chatId = push.readNullableString(Resources.chatIdColumn);
    if (Object.isNull(chatId))
      return [];
    const pullRequest = new CreatedPullRequest(chatId, found.host, found.path, head.number, head.branch, head.url, createdAt);
    return await transaction.executeAsync(new SqlQuery(Resources.insertCreatedPullRequest,
      [chatId, head.url, JSON.stringify(pullRequest.toJson()), createdAt, 1])) > 0 ? [pullRequest] : [];
  }

  private static pusherOf(push: DataRecord): string {
    return JSON.stringify([push.readNullableString(Resources.chatIdColumn), push.readNullableString(Resources.teammateIdColumn)]);
  }

  private static async releaseAsync(push: BranchPush, chatId: string | null, transaction: SqlTransaction): Promise<readonly CreatedPullRequest[]> {
    const lost = (await transaction.queryAsync(new SqlQuery(Resources.selectLostChatPullRequests, [chatId, push.host, push.path, push.branch])))
      .map(t => CreatedPullRequest.fromReader(JsonReader.parse(t.readString(Resources.jsonColumn))));
    for (const pullRequest of lost)
      await transaction.executeAsync(new SqlQuery(Resources.deleteCreatedPullRequest, [pullRequest.chatId, pullRequest.url]));
    return lost;
  }
}
