/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { CreatedPullRequest } from "@noldova/teamrun.protocol";

export class CreatedPullRequestChange {
  public readonly pullRequest: CreatedPullRequest;
  public readonly isReleased: boolean;

  public constructor(pullRequest: CreatedPullRequest, isReleased: boolean) {
    this.pullRequest = pullRequest;
    this.isReleased = isReleased;
  }

  public applyTo(created: ReadonlyMap<string, readonly CreatedPullRequest[]>): ReadonlyMap<string, readonly CreatedPullRequest[]> {
    const others = (created.get(this.pullRequest.chatId) ?? []).filter(t => t.url !== this.pullRequest.url);
    return new Map([...created, [this.pullRequest.chatId, this.isReleased ? others : [this.pullRequest, ...others]]]);
  }
}
