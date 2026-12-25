/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushedRepository } from "@noldova/teamrun.protocol";

import { PullRequestBranch } from "./pull-request-branch";
import type { RecordedPullRequest } from "./recorded-pull-request";

export class PullRequestRecord {
  public readonly pullRequests: readonly RecordedPullRequest[];
  public readonly repositories: readonly PushedRepository[];
  public readonly unreadFolders: readonly string[];

  public constructor(pullRequests: readonly RecordedPullRequest[], repositories: readonly PushedRepository[], unreadFolders: readonly string[]) {
    this.pullRequests = [...pullRequests];
    this.repositories = [...repositories];
    this.unreadFolders = [...unreadFolders];
  }

  public get isEmpty(): boolean {
    return this.pullRequests.length === 0 && this.repositories.length === 0 && this.unreadFolders.length === 0;
  }

  public has(url: string): boolean {
    return this.pullRequests.some(t => t.head.url === url);
  }

  public names(repository: PushedRepository): boolean {
    return [...this.repositories, ...this.pullRequests].some(t => t.host === repository.host && t.path === repository.path);
  }

  public on(branches: ReadonlySet<string>): PullRequestRecord {
    return new PullRequestRecord(this.pullRequests.filter(({ host, path, head }) =>
      branches.has(new PullRequestBranch(host, path, head.branch).key) || branches.has(PullRequestBranch.recorded(host, path, head.branch, head.number).key)),
    [], []);
  }

  public without(isLeftOut: (url: string) => boolean): PullRequestRecord {
    return new PullRequestRecord(this.pullRequests.filter(t => !isLeftOut(t.head.url)), this.repositories, this.unreadFolders);
  }
}
