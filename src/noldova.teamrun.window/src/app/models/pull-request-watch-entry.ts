/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import type { PullRequestBranch } from "./pull-request-branch";
import type { PullRequestRead } from "./pull-request-read";

export class PullRequestWatchEntry {
  public readonly branch: PullRequestBranch;
  public readonly read: WritableSignal<PullRequestRead | null> = signal(null);
  public readonly numbers: Map<number, number> = new Map();
  public holders: number = 0;
  public failures: number = 0;
  public reading: number = 0;
  public readAt: number = 0;
  public dueAt: number = 0;
  public wakeAt: number = 0;
  public postponed: number = 0;
  public hasFailure: boolean = false;
  public isOwed: boolean = false;
  public isUnsettled: boolean = false;
  public cancel: (() => void) | null = null;

  public constructor(branch: PullRequestBranch) {
    this.branch = branch;
  }
}
