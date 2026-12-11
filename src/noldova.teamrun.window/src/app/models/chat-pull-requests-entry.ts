/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import type { PullRequestBranch } from "./pull-request-branch";
import type { PullRequestRead } from "./pull-request-read";

export class ChatPullRequestsEntry {
  public readonly chatId: string;
  public readonly branches: WritableSignal<readonly PullRequestBranch[]> = signal([]);
  public readonly reads: WritableSignal<readonly Signal<PullRequestRead | null>[]> = signal([]);
  public readonly repositories: WritableSignal<readonly string[]> = signal([]);
  public readonly sourced: WritableSignal<boolean> = signal(false);
  public readonly failures: WritableSignal<readonly string[]> = signal([]);
  public written: readonly string[] | null = null;
  public folderKey: string | null = null;
  public holders: number = 0;
  public reading: number = 0;

  public constructor(chatId: string) {
    this.chatId = chatId;
  }
}
