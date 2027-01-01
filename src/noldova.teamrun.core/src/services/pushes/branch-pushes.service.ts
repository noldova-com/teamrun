/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  Event, EventName, type MissingPullRequests, type PullRequestEndParams, PullRequestsMatch, type PullRequestsMatchParams, type PullRequestsOpenParams,
  PushedRepository, PushedRepositoryList, TeammatePullRequestList
} from "@noldova/teamrun.protocol";

import type { IBranchPushesService } from "../../interfaces/i-branch-pushes.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class BranchPushesService implements IBranchPushesService {
  private readonly context: DatabaseContext;
  private readonly events: IEventSink;

  public constructor(context: DatabaseContext, events: IEventSink) {
    this.context = context;
    this.events = events;
  }

  public async listRepositoriesAsync(): Promise<PushedRepositoryList> {
    return new PushedRepositoryList(await this.context.branchPushes.listRepositoriesAsync());
  }

  public async listOfTeammateAsync(teammateId: string): Promise<TeammatePullRequestList> {
    const store = this.context.branchPushes;
    return new TeammatePullRequestList(await store.listOfTeammateAsync(teammateId), await store.listRepositoriesOfTeammateAsync(teammateId),
      store.unreadFoldersOf(teammateId));
  }

  public async matchAsync(params: PullRequestsMatchParams): Promise<PullRequestsMatch> {
    const store = this.context.branchPushes;
    const found = new Set(params.pullRequests.map(t => params.pushedBranchOf(t)));
    const unmatched: string[] = [];
    const claims = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const branches = (await store.listBranchesAsync(params.host, params.pushedPath, transaction)).filter(t => !found.has(t)).toSorted();
      const after = params.afterBranch ?? String.empty;
      unmatched.push(...branches.filter(t => t > after), ...branches.filter(t => t <= after));
      return await store.matchAsync(params, new Date().toISOString(), transaction);
    });
    for (const pullRequest of claims.created)
      this.events.publish(new Event(EventName.PullRequestCreated, pullRequest.toJson()));
    if (claims.isGiven)
      this.events.publish(new Event(EventName.TeammatePullRequestsChanged, null));
    return new PullRequestsMatch(unmatched.slice(0, Resources.unmatchedBranchLimit), claims.undecided, claims.unreadTexts);
  }

  public async noteOpenAsync(params: PullRequestsOpenParams): Promise<MissingPullRequests> {
    const { missing, isReopened } = await this.context.database.connection.runInTransactionAsync(t =>
      this.context.branchPushes.noteOpenAsync(params, Date.now(), t));
    if (isReopened)
      this.tellReopened(new PushedRepository(params.host, params.path));
    return missing;
  }

  public async endAsync(params: PullRequestEndParams): Promise<void> {
    const { chatId, reopened } = await this.context.database.connection.runInTransactionAsync(t => this.context.branchPushes.endAsync(params, t));
    if (!Object.isNull(chatId))
      this.context.workResults.noteChanged(chatId);
    if (!Object.isNull(reopened))
      this.tellReopened(reopened);
  }

  private tellReopened(repository: PushedRepository): void {
    this.events.publish(new Event(EventName.PullRequestReopened, repository.toJson()));
  }
}
