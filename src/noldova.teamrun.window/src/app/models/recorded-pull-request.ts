/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PullRequestHead } from "@noldova/teamrun.protocol";

export class RecordedPullRequest {
  public readonly host: string;
  public readonly path: string;
  public readonly head: PullRequestHead;
  public readonly recordedAt: number;

  public constructor(host: string, path: string, head: PullRequestHead, recordedAt: number) {
    this.host = host;
    this.path = path;
    this.head = head;
    this.recordedAt = recordedAt;
  }
}
