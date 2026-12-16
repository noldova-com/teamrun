/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "./chat-pull-request";
import type { SourceFailure } from "./source-failure";

export class OpenPullRequestList {
  public static readonly reading: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Reading, [], [], []);
  public static readonly none: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Shown, [], [], []);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly unread: readonly SourceFailure[];
  public readonly hints: readonly string[];

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], unread: readonly SourceFailure[], hints: readonly string[]) {
    this.state = state;
    this.items = [...items];
    this.unread = [...new Map(unread.map(t => [t.text, t])).values()];
    this.hints = [...new Set(hints)];
  }

  public get failures(): readonly string[] {
    return this.unread.map(t => t.text);
  }
}
