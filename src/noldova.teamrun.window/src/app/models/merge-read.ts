/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReviewDecision } from "@noldova/git.hosting.protocol";

import type { ChatPullRequest } from "./chat-pull-request";

export class MergeRead {
  private readonly item: ChatPullRequest;
  private readonly commit: string | null;
  private readonly decision: ReviewDecision | null;

  public isUnknown: boolean = false;

  public constructor(item: ChatPullRequest) {
    this.item = item;
    this.commit = item.commit;
    this.decision = item.reviewDecision;
  }

  public answers(item: ChatPullRequest): boolean {
    return item.commit === this.commit && item.reviewDecision === this.decision && (!this.isUnknown || item === this.item);
  }
}
