/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import type { IPullRequestTimer } from "../interfaces/i-pull-request-timer";
import type { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestActing } from "./pull-request-acting";
import { PullRequestActings } from "./pull-request-actings";
import { PullRequestWatch } from "./pull-request-watch";

export class MergeReads {
  private readonly context: IWindowPartContext;
  private readonly timer: IPullRequestTimer;
  private readonly askedAgain: WeakSet<ChatPullRequest> = new WeakSet();
  private waiting: readonly ChatPullRequest[] = [];
  private known: readonly ChatPullRequest[] = [];
  private running: number = 0;

  public constructor(context: IWindowPartContext, timer: IPullRequestTimer) {
    this.context = context;
    this.timer = timer;
  }

  public follow(items: readonly ChatPullRequest[], isWhole: boolean): void {
    this.waiting = items;
    if (isWhole) {
      const left = this.known.filter(t => !items.some(u => u.item.url === t.item.url));
      for (const item of items.filter(t => left.some(u => MergeReads.areTogether(t, u))))
        this.actingOf(item).forgetMergeRead();
      this.known = items;
    }
    this.readNext();
  }

  private readNext(): void {
    while (this.running < Resources.mergeReadsAtOnce && !PullRequestWatch.of(this.context).isLimited) {
      const item = this.waiting.find(t => this.actingOf(t).owesMergeRead(t));
      if (Object.isUndefined(item))
        return;
      void this.readAsync(item);
    }
  }

  private async readAsync(item: ChatPullRequest): Promise<void> {
    this.running++;
    try {
      if (!await this.actingOf(item).readMergeAsync(item))
        this.askAgainLater(item);
    }
    finally {
      this.running--;
      this.readNext();
    }
  }

  private askAgainLater(item: ChatPullRequest): void {
    if (this.askedAgain.has(item))
      return;
    this.askedAgain.add(item);
    this.timer.after(Resources.mergeReadAgainDelay, () => {
      if (!this.waiting.includes(item))
        return;
      this.actingOf(item).forgetMergeRead();
      this.readNext();
    });
  }

  private actingOf(item: ChatPullRequest): PullRequestActing {
    return PullRequestActings.of(this.context).actingOf(item.item.reference);
  }

  private static areTogether(one: ChatPullRequest, other: ChatPullRequest): boolean {
    const [a, b] = [one.item.reference, other.item.reference];
    return a.host === b.host && a.place === b.place && a.owner === b.owner && a.repository === b.repository;
  }
}
