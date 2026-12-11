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

  public constructor(pullRequest: ChatPullRequest | null, failure: string | null = null) {
    this.pullRequest = pullRequest;
    this.failure = failure;
  }
}
