/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CreatedPullRequest } from "@noldova/teamrun.protocol";

export class PullRequestClaims {
  public readonly created: readonly CreatedPullRequest[];
  public readonly undecided: readonly string[];
  public readonly isGiven: boolean;
  public readonly unreadTexts: readonly string[];

  public constructor(created: readonly CreatedPullRequest[], undecided: readonly string[], isGiven: boolean, unreadTexts: readonly string[]) {
    this.created = [...created];
    this.undecided = [...undecided];
    this.isGiven = isGiven;
    this.unreadTexts = [...unreadTexts];
  }
}
