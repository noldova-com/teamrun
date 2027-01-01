/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MissingPullRequests } from "@noldova/teamrun.protocol";

export class PullRequestSightings {
  public readonly missing: MissingPullRequests;
  public readonly isReopened: boolean;

  public constructor(missing: MissingPullRequests, isReopened: boolean) {
    this.missing = missing;
    this.isReopened = isReopened;
  }
}
