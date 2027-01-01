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
  type CreatedPullRequest, MethodName, MissingPullRequests, ProtocolException, PullRequestEndParams, PullRequestsOpenParams, PushedRepository
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestDeniedException } from "../exceptions/pull-request-denied.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { PullRequestBranch } from "../models/pull-request-branch";
import { PullRequestEndsRead } from "../models/pull-request-ends-read";
import { PullRequestLookUp } from "../models/pull-request-look-up";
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

  public async readLeftAsync(repository: PushedRepository, open: ReadonlySet<number>, isWhole: boolean, limit: RateLimit): Promise<PullRequestEndsRead> {
    const { host, path } = repository;
    const times: number[] = [];
    let failure: string | null = null;
    try {
      const { pullRequests, nextAt, sightings } = await this.sendOpenAsync(host, path, [...open], isWhole);
      if (!Object.isNull(nextAt))
        times.push(Date.parse(nextAt));
      for (const group of PullRequestEnds.groupsOf(pullRequests)) {
        if (limit.until > this.timer.now()) {
          failure ??= limit.failure;
          break;
        }
        const reads = await Promise.all(group.map(t => this.tryReadAsync(t, sightings, limit)));
        failure ??= reads.find(t => !Object.isNull(t.failure))?.failure ?? null;
        const left = reads.filter(t => Object.isNull(t.failure) && !t.isEnded);
        if (left.length === 0)
          continue;
        await this.sendOpenAsync(host, path, left.filter(t => t.isOpen).map(t => t.number), false, left.map(t => t.number));
        times.push(this.timer.now() + Resources.pullRequestLongestReadInterval);
      }
    }
    catch (error) {
      failure ??= PullRequestEnds.failureOf(error, limit);
    }
    return new PullRequestEndsRead(failure, times.length === 0 ? null : Math.min(...times));
  }

  public async noteAsync({ host, path }: PullRequestBranch, item: HostItem): Promise<void> {
    if (PullRequestEnds.isOpen(item))
      await this.tellOpenAsync(new PushedRepository(host, path), [item.reference.number]);
    else if (item.state === ReferenceState.Merged)
      await this.endAsync(item.url, item, null);
  }

  private async sendOpenAsync(host: string, path: string, numbers: readonly number[], isWhole: boolean,
    lookedUp: readonly number[] = []): Promise<MissingPullRequests> {
    return MissingPullRequests.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestsOpen),
      new PullRequestsOpenParams(host, path, numbers, isWhole, lookedUp).toJson()));
  }

  private async tryReadAsync(pullRequest: CreatedPullRequest, sightings: number, limit: RateLimit): Promise<PullRequestLookUp> {
    try {
      const read = await this.reads.readNumberAsync(PullRequestEnds.branchOf(pullRequest), pullRequest.number);
      const isOpen = !Object.isNull(read) && PullRequestEnds.isOpen(read.item);
      const isEnded = !Object.isNull(read) && !isOpen;
      if (isEnded)
        await this.endAsync(pullRequest.url, read.item, sightings);
      return new PullRequestLookUp(pullRequest.number, isOpen, isEnded);
    }
    catch (error) {
      return new PullRequestLookUp(pullRequest.number, false, false, PullRequestEnds.failureOf(error, limit));
    }
  }

  private async endAsync(url: string, { state, title, closedAt }: HostItem, sightings: number | null): Promise<void> {
    const mergedAt = state === ReferenceState.Merged && !Object.isNull(closedAt) ? new Date(closedAt).toISOString() : null;
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestEnd),
      new PullRequestEndParams(url, title, mergedAt, sightings).toJson());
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
