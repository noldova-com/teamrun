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
import type { ChatPullRequest } from "../models/chat-pull-request";
import type { PullRequestActing } from "./pull-request-acting";
import { PullRequestActings } from "./pull-request-actings";
import { PullRequestWatch } from "./pull-request-watch";

export class MergeReads {
  private readonly context: IWindowPartContext;
  private waiting: readonly ChatPullRequest[] = [];
  private running: number = 0;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public follow(items: readonly ChatPullRequest[]): void {
    this.waiting = items;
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
      await this.actingOf(item).readMergeAsync(item);
    }
    finally {
      this.running--;
      this.readNext();
    }
  }

  private actingOf(item: ChatPullRequest): PullRequestActing {
    return PullRequestActings.of(this.context).actingOf(item.item.reference);
  }
}
