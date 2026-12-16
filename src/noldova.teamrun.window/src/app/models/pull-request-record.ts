/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushedRepository } from "@noldova/teamrun.protocol";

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

  public without(isLeftOut: (url: string) => boolean): PullRequestRecord {
    return new PullRequestRecord(this.pullRequests.filter(t => !isLeftOut(t.head.url)), this.repositories, this.unreadFolders);
  }
}
