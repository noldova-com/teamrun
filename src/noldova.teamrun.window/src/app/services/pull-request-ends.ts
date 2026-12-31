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
  type CreatedPullRequest, CreatedPullRequestList, MethodName, ProtocolException, PullRequestEndParams, PullRequestsOpenParams, type PushedRepository
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestDeniedException } from "../exceptions/pull-request-denied.exception";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import { PullRequestBranch } from "../models/pull-request-branch";
import type { PullRequestRead } from "../models/pull-request-read";
import type { RateLimit } from "../models/rate-limit";
import { PullRequestReads } from "./pull-request-reads";

export class PullRequestEnds {
  private static readonly openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];

  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly reads: PullRequestReads;
  private readonly seenOpen: Set<string> = new Set();
  private readonly noted: Set<string> = new Set();

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.context = context;
    this.timer = timer;
    this.reads = new PullRequestReads(context);
  }

  public async noteOpenAsync({ host, path }: PushedRepository, open: ReadonlySet<number>, isWhole: boolean, limit: RateLimit): Promise<string | null> {
    const failures: string[] = [];
    try {
      for (const group of PullRequestEnds.groupsOf(await this.sendOpenAsync(host, path, [...open], isWhole))) {
        if (limit.until > this.timer.now()) {
          failures.push(limit.failure);
          break;
        }
        failures.push(...(await Promise.all(group.map(t => this.tryEndAsync(t, limit)))).flat());
      }
    }
    catch (error) {
      failures.push(PullRequestEnds.failureOf(error, limit));
    }
    return failures.at(0) ?? null;
  }

  public async noteReadAsync({ host, path }: PullRequestBranch, read: PullRequestRead): Promise<void> {
    const items = [read.pullRequest, ...read.others].flatMap(t => Object.isNull(t) ? [] : [t.item]);
    const open = items.filter(t => PullRequestEnds.isOpen(t));
    for (const { url } of open)
      this.seenOpen.add(url);
    const merged = items.filter(t => t.state === ReferenceState.Merged && this.seenOpen.has(t.url));
    const sighted = open.filter(t => !this.noted.has(t.url));
    if (sighted.length > 0) {
      await this.sendOpenAsync(host, path, sighted.map(t => t.reference.number), false);
      for (const { url } of sighted)
        this.noted.add(url);
    }
    for (const item of merged) {
      await this.endAsync(item.url, item);
      this.seenOpen.delete(item.url);
      this.noted.delete(item.url);
    }
  }

  private async sendOpenAsync(host: string, path: string, numbers: readonly number[], isWhole: boolean): Promise<readonly CreatedPullRequest[]> {
    return CreatedPullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestsOpen),
      new PullRequestsOpenParams(host, path, numbers, isWhole).toJson())).pullRequests;
  }

  private async tryEndAsync(pullRequest: CreatedPullRequest, limit: RateLimit): Promise<readonly string[]> {
    try {
      const item = (await this.reads.readNumberAsync(PullRequestEnds.branchOf(pullRequest), pullRequest.number))?.item;
      if (!PullRequestEnds.isOpen(item))
        await this.endAsync(pullRequest.url, item);
      return [];
    }
    catch (error) {
      return [PullRequestEnds.failureOf(error, limit)];
    }
  }

  private async endAsync(url: string, item: HostItem | undefined): Promise<void> {
    const mergedAt = item?.state === ReferenceState.Merged && !Object.isNull(item.closedAt) ? new Date(item.closedAt).toISOString() : null;
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestEnd),
      new PullRequestEndParams(url, item?.title ?? String.empty, mergedAt).toJson());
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

  private static isOpen(item: HostItem | undefined): boolean {
    return !Object.isUndefined(item) && PullRequestEnds.openStates.includes(item.state);
  }
}
