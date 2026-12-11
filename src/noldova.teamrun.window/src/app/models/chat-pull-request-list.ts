/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "./chat-pull-request";

export class ChatPullRequestList {
  public static readonly reading: ChatPullRequestList = new ChatPullRequestList(TeammateSourceState.Reading, [], []);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly repositories: readonly string[];
  public readonly failure: string | null;

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], repositories: readonly string[], failure: string | null = null) {
    this.state = state;
    this.items = items;
    this.repositories = repositories;
    this.failure = failure;
  }
}
