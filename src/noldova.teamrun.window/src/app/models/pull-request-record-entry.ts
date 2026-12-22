/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import type { FollowedPullRequest } from "./followed-pull-request";
import type { PullRequestRecord } from "./pull-request-record";
import type { SourceFailure } from "./source-failure";

export class PullRequestRecordEntry {
  public readonly id: string;
  public readonly record: WritableSignal<PullRequestRecord | null> = signal(null);
  public readonly failure: WritableSignal<SourceFailure | null> = signal(null);
  public readonly followed: WritableSignal<readonly FollowedPullRequest[]> = signal([]);
  public holders: number = 0;
  public reading: number = 0;

  public constructor(id: string) {
    this.id = id;
  }
}
