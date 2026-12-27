/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import type { FollowedBranch } from "./followed-branch";
import type { PullRequestBranch } from "./pull-request-branch";
import type { SourceFailure } from "./source-failure";

export class ChatPullRequestsEntry {
  public readonly chatId: string;
  public readonly followed: WritableSignal<readonly FollowedBranch[]> = signal([]);
  public readonly detached: WritableSignal<readonly PullRequestBranch[]> = signal([]);
  public readonly repositories: WritableSignal<readonly string[]> = signal([]);
  public readonly sourced: WritableSignal<boolean> = signal(false);
  public readonly isComplete: WritableSignal<boolean> = signal(false);
  public readonly failures: WritableSignal<readonly SourceFailure[]> = signal([]);
  public readonly heads: Map<string, PullRequestBranch | null> = new Map();
  public written: readonly string[] | null = null;
  public folderKey: string | null = null;
  public holders: number = 0;
  public reading: number = 0;

  public constructor(chatId: string) {
    this.chatId = chatId;
  }
}
