/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ChatPullRequest } from "./chat-pull-request";

export class PullRequestRead {
  public readonly pullRequest: ChatPullRequest | null;
  public readonly failure: string | null;

  public readonly others: readonly ChatPullRequest[];
  public readonly unread: ReadonlyMap<number, string>;
  public readonly asked: ReadonlySet<number>;

  public constructor(pullRequest: ChatPullRequest | null, failure: string | null = null, others: readonly ChatPullRequest[] = [],
    unread: ReadonlyMap<number, string> = new Map(), asked: Iterable<number> = []) {
    this.pullRequest = pullRequest;
    this.failure = failure;
    this.others = [...others];
    this.unread = new Map(unread);
    this.asked = new Set(asked);
  }

  public isPending(number: number): boolean {
    return !this.asked.has(number) && Object.isNull(this.numbered(number));
  }

  public withUnread(unread: ReadonlyMap<number, string>): PullRequestRead {
    return new PullRequestRead(this.pullRequest, this.failure, this.others, new Map([...this.unread, ...unread]), [...this.asked, ...unread.keys()]);
  }

  public unreadOf(number: number): string | null {
    return this.unread.get(number) ?? null;
  }

  public numbered(number: number): ChatPullRequest | null {
    return [this.pullRequest, ...this.others].find(t => t?.item.reference.number === number) ?? null;
  }
}
