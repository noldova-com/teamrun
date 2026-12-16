/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import type { TeammatePullRequestList } from "@noldova/teamrun.protocol";

import type { FollowedPullRequest } from "./followed-pull-request";

export class TeammateRecordEntry {
  public readonly teammateId: string;
  public readonly record: WritableSignal<TeammatePullRequestList | null> = signal(null);
  public readonly failure: WritableSignal<string | null> = signal(null);
  public readonly followed: WritableSignal<readonly FollowedPullRequest[]> = signal([]);
  public holders: number = 0;
  public reading: number = 0;

  public constructor(teammateId: string) {
    this.teammateId = teammateId;
  }
}
