/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "./chat-pull-request";
import type { PullRequestBranch } from "./pull-request-branch";
import type { SourceFailure } from "./source-failure";

export class ChatPullRequestList {
  public static readonly reading: ChatPullRequestList = new ChatPullRequestList(TeammateSourceState.Reading, [], [], [], [], true);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly repositories: readonly string[];
  public readonly branches: readonly PullRequestBranch[];
  public readonly failures: readonly SourceFailure[];
  public readonly isPending: boolean;

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], repositories: readonly string[], branches: readonly PullRequestBranch[],
    failures: readonly SourceFailure[], isPending: boolean) {
    this.state = state;
    this.items = items;
    this.repositories = repositories;
    this.branches = branches;
    this.failures = failures;
    this.isPending = isPending;
  }
}
