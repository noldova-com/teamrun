/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateSourceState } from "../enums/teammate-source-state";
import type { ChatPullRequest } from "./chat-pull-request";
import type { NumberedPullRequest } from "./numbered-pull-request";
import type { SourceFailure } from "./source-failure";

export class OpenPullRequestList {
  public static readonly reading: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Reading, [], [], []);
  public static readonly none: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Shown, [], [], []);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly numbered: readonly NumberedPullRequest[];
  public readonly unread: readonly SourceFailure[];

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], numbered: readonly NumberedPullRequest[],
    unread: readonly SourceFailure[]) {
    this.state = state;
    this.items = [...items];
    this.numbered = [...numbered];
    const unique = new Map<string, SourceFailure>();
    for (const failure of unread)
      unique.set(failure.text, failure);
    this.unread = [...unique.values()];
  }

  public get total(): number {
    return this.items.length + this.numbered.length;
  }

  public get failures(): readonly string[] {
    return this.unread.map(t => t.text);
  }
}
