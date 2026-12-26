/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { GitHubNames } from "@noldova/git.github.protocol";
import { BranchPullRequest, BranchQuery, HostItem, HostPullRequestBatch, type HostPullRequestBatchEntry,
  PullRequestBatchQuery } from "@noldova/git.hosting.protocol";

import { ChatPullRequest } from "../models/chat-pull-request";
import { PullRequestBatchItem } from "../models/pull-request-batch-item";
import type { PullRequestBranch } from "../models/pull-request-branch";

export class PullRequestReads {
  private readonly context: IWindowPartContext;
  private waiting: readonly PullRequestBatchItem[] = [];

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async readBranchAsync(branch: PullRequestBranch): Promise<ChatPullRequest | null> {
    if (branch.isBatched)
      return this.batchAsync(branch, branch.number);
    return ChatPullRequest.of(BranchPullRequest.fromJson(await this.context.requestAsync(GitHubNames.readBranchPullRequestMethod,
      new BranchQuery(branch.host, branch.path, branch.branch, null).toJson())));
  }

  public async readNumberAsync(branch: PullRequestBranch, number: number): Promise<ChatPullRequest | null> {
    if (branch.isBatched)
      return this.batchAsync(branch, number);
    const answer = await this.context.requestAsync(GitHubNames.readReferenceMethod, branch.referenceOf(number).toJson());
    return Object.isNull(answer) ? null : ChatPullRequest.ofItem(HostItem.fromJson(answer));
  }

  private batchAsync(branch: PullRequestBranch, number: number | null): Promise<ChatPullRequest | null> {
    if (this.waiting.length === 0)
      queueMicrotask(() => this.send());
    return new Promise((resolve, reject) => {
      this.waiting = [...this.waiting, new PullRequestBatchItem(branch, number, resolve, reject)];
    });
  }

  private send(): void {
    const items = this.waiting;
    this.waiting = [];
    for (let start = 0; start < items.length; start += PullRequestBatchQuery.maximumCount)
      void this.sendAsync(items.slice(start, start + PullRequestBatchQuery.maximumCount));
  }

  private async sendAsync(items: readonly PullRequestBatchItem[]): Promise<void> {
    const references = items.flatMap(t => Object.isNull(t.number) ? [] : [t.branch.referenceOf(t.number)]);
    const branches = items.filter(t => Object.isNull(t.number));
    try {
      const batch = HostPullRequestBatch.fromJson(await this.context.requestAsync(GitHubNames.readPullRequestBatchMethod,
        new PullRequestBatchQuery(references, branches.map(t => t.repositoryBranch)).toJson()));
      PullRequestReads.settle(items.filter(t => !Object.isNull(t.number)), batch.references);
      PullRequestReads.settle(branches, batch.branches);
    }
    catch (error) {
      for (const item of items)
        item.fail(error);
    }
  }

  private static settle(items: readonly PullRequestBatchItem[], entries: readonly HostPullRequestBatchEntry[]): void {
    const answers = items.length === entries.length ? entries : [];
    for (const [index, item] of items.entries())
      item.settle(answers[index]);
  }
}
