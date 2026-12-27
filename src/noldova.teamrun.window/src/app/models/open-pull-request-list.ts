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
import { SourceFailure } from "./source-failure";

export class OpenPullRequestList {
  public static readonly reading: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Reading, [], [], [], [], true);
  public static readonly none: OpenPullRequestList = new OpenPullRequestList(TeammateSourceState.Shown, [], [], [], [], false);

  public readonly state: TeammateSourceState;
  public readonly items: readonly ChatPullRequest[];
  public readonly asked: readonly ChatPullRequest[];
  public readonly numbered: readonly NumberedPullRequest[];
  public readonly unread: readonly SourceFailure[];
  public readonly isPending: boolean;

  public constructor(state: TeammateSourceState, items: readonly ChatPullRequest[], asked: readonly ChatPullRequest[],
    numbered: readonly NumberedPullRequest[], unread: readonly SourceFailure[], isPending: boolean) {
    this.state = state;
    this.items = [...items];
    this.asked = [...asked];
    this.numbered = [...numbered];
    this.unread = SourceFailure.unique(unread);
    this.isPending = isPending;
  }

  public get total(): number {
    return this.items.length + this.numbered.length;
  }

  public get failures(): readonly string[] {
    return [...new Set(this.unread.map(t => t.text))];
  }
}
