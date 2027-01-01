/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { HostingProtocolException, type HostItem, ReferenceState } from "@noldova/git.hosting.protocol";
import {
  type CreatedPullRequest, CreatedPullRequestList, MethodName, ProtocolException, PullRequestEndParams, PullRequestsOpenParams, PushedRepository
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestDeniedException } from "../exceptions/pull-request-denied.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestEndsRead } from "../models/pull-request-ends-read";
import type { PullRequestRead } from "../models/pull-request-read";
import type { RateLimit } from "../models/rate-limit";
import { PullRequestReads } from "./pull-request-reads";

export class PullRequestEnds {
  private static readonly openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly reads: PullRequestReads;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.context = context;
    this.timer = timer;
    this.reads = new PullRequestReads(context);
  }

  public async tellOpenAsync({ host, path }: PushedRepository, numbers: readonly number[]): Promise<void> {
    if (numbers.length > 0)
      await this.sendOpenAsync(host, path, numbers, false);
  }

  public async readLeftAsync({ host, path }: PushedRepository, open: ReadonlySet<number>, isWhole: boolean, limit: RateLimit): Promise<PullRequestEndsRead> {
    const reads: PullRequestEndsRead[] = [];
    try {
      for (const group of PullRequestEnds.groupsOf(await this.sendOpenAsync(host, path, [...open], isWhole))) {
        if (limit.until > this.timer.now()) {
          reads.push(new PullRequestEndsRead(limit.failure, true));
          break;
        }
        reads.push(...await Promise.all(group.map(t => this.tryReadAsync(t, limit))));
      }
    }
    catch (error) {
      reads.push(new PullRequestEndsRead(PullRequestEnds.failureOf(error, limit), true));
    }
    return new PullRequestEndsRead(reads.find(t => !Object.isNull(t.failure))?.failure ?? null, reads.some(t => t.isDue));
  }

  public async noteReadAsync({ host, path }: PullRequestBranch, read: PullRequestRead): Promise<void> {
    const items = [read.pullRequest, ...read.others].flatMap(t => Object.isNull(t) ? [] : [t.item]);
    await this.tellOpenAsync(new PushedRepository(host, path), items.filter(t => PullRequestEnds.isOpen(t)).map(t => t.reference.number));
    for (const item of items.filter(t => t.state === ReferenceState.Merged))
      await this.endAsync(item.url, item);
  }

  private async sendOpenAsync(host: string, path: string, numbers: readonly number[], isWhole: boolean): Promise<readonly CreatedPullRequest[]> {
    return CreatedPullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestsOpen),
      new PullRequestsOpenParams(host, path, numbers, isWhole).toJson())).pullRequests;
  }

  private async tryReadAsync(pullRequest: CreatedPullRequest, limit: RateLimit): Promise<PullRequestEndsRead> {
    try {
      const read = await this.reads.readNumberAsync(PullRequestEnds.branchOf(pullRequest), pullRequest.number);
      const isDue = Object.isNull(read) || PullRequestEnds.isOpen(read.item);
      if (isDue)
        await this.tellOpenAsync(new PushedRepository(pullRequest.host, pullRequest.path), Object.isNull(read) ? [] : [pullRequest.number]);
      else
        await this.endAsync(pullRequest.url, read.item);
      return new PullRequestEndsRead(null, isDue);
    }
    catch (error) {
      return new PullRequestEndsRead(PullRequestEnds.failureOf(error, limit), true);
    }
  }

  private async endAsync(url: string, { state, title, closedAt }: HostItem): Promise<void> {
    const mergedAt = state === ReferenceState.Merged && !Object.isNull(closedAt) ? new Date(closedAt).toISOString() : null;
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestEnd), new PullRequestEndParams(url, title, mergedAt).toJson());
  }

  private static groupsOf(pullRequests: readonly CreatedPullRequest[]): readonly (readonly CreatedPullRequest[])[] {
    return pullRequests.some(t => PullRequestEnds.branchOf(t).isBatched) ? [pullRequests] : pullRequests.map(t => [t]);
  }

  private static branchOf({ host, path, branch, number }: CreatedPullRequest): PullRequestBranch {
    return PullRequestBranch.recorded(host, path, branch, number);
  }

  private static failureOf(error: unknown, limit: RateLimit): string {
    if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof HostingProtocolException
      || error instanceof ProtocolException || error instanceof PullRequestDeniedException))
      throw error;
    limit.extend(error);
    return error.message;
  }

  private static isOpen(item: HostItem): boolean {
    return PullRequestEnds.openStates.includes(item.state);
  }
}
