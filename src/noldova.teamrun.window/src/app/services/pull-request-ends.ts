/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { type HostItem, ReferenceState } from "@noldova/git.hosting.protocol";
import {
  type CreatedPullRequest, CreatedPullRequestList, MethodName, PullRequestEndParams, PullRequestsOpenParams, type PushedRepository
} from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { PullRequestBranch } from "../models/pull-request-branch";
import type { PullRequestRead } from "../models/pull-request-read";
import { PullRequestReads } from "./pull-request-reads";

export class PullRequestEnds {
  private static readonly openStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft];

  private readonly context: IWindowPartContext;
  private readonly reads: PullRequestReads;

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.reads = new PullRequestReads(context);
  }

  public async noteOpenAsync(repository: PushedRepository, open: ReadonlySet<number>): Promise<void> {
    const { pullRequests } = CreatedPullRequestList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestsOpen),
      new PullRequestsOpenParams(repository.host, repository.path, [...open]).toJson()));
    await Promise.all(pullRequests.map(t => this.readEndAsync(t)));
  }

  public async noteReadAsync(previous: PullRequestRead | null, read: PullRequestRead): Promise<void> {
    const merged = [read.pullRequest, ...read.others].flatMap(t => Object.isNullOrUndefined(t) || t.item.state !== ReferenceState.Merged ? [] : [t.item]);
    await Promise.all(merged.filter(t => PullRequestEnds.isOpen(previous?.numbered(t.reference.number)?.item)).map(t => this.endAsync(t.url, t)));
  }

  private async readEndAsync(pullRequest: CreatedPullRequest): Promise<void> {
    const { host, path, branch, number, url } = pullRequest;
    const item = (await this.reads.readNumberAsync(PullRequestBranch.recorded(host, path, branch, number), number))?.item;
    if (!PullRequestEnds.isOpen(item))
      await this.endAsync(url, item);
  }

  private async endAsync(url: string, item: HostItem | undefined): Promise<void> {
    const mergedAt = item?.state === ReferenceState.Merged && !Object.isNull(item.closedAt) ? new Date(item.closedAt).toISOString() : null;
    await this.context.requestAsync(Resources.formatQualifiedName(MethodName.PullRequestEnd),
      new PullRequestEndParams(url, item?.title ?? String.empty, mergedAt).toJson());
  }

  private static isOpen(item: HostItem | undefined): boolean {
    return !Object.isUndefined(item) && PullRequestEnds.openStates.includes(item.state);
  }
}
