/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "./chat-pull-request";

export class OpenPullRequestList {
  public static readonly reading: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Reading, [], [], []);
  public static readonly none: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Shown, [], [], []);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly failures: readonly string[];
  public readonly hints: readonly string[];

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], failures: readonly string[], hints: readonly string[]) {
    this.state = state;
    this.items = [...items];
    this.failures = [...new Set(failures)];
    this.hints = [...new Set(hints)];
  }
}
