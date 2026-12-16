/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatPullRequest } from "./chat-pull-request";

export class PullRequestRead {
  public readonly pullRequest: ChatPullRequest | null;
  public readonly failure: string | null;

  public readonly others: readonly ChatPullRequest[];
  public readonly unread: ReadonlyMap<number, string>;

  public constructor(pullRequest: ChatPullRequest | null, failure: string | null = null, others: readonly ChatPullRequest[] = [],
    unread: ReadonlyMap<number, string> = new Map()) {
    this.pullRequest = pullRequest;
    this.failure = failure;
    this.others = [...others];
    this.unread = new Map(unread);
  }

  public unreadOf(number: number): string | null {
    return this.unread.get(number) ?? null;
  }

  public numbered(number: number): ChatPullRequest | null {
    return [this.pullRequest, ...this.others].find(t => t?.item.reference.number === number) ?? null;
  }
}
