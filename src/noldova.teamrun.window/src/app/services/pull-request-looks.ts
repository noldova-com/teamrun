/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { GitHubLooks } from "@noldova/git.github.window";
import { ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";

import { Resources } from "../../resources";
import { PullRequestLookMissingException } from "../exceptions/pull-request-look-missing.exception";
import type { ChatPullRequest } from "../models/chat-pull-request";
import { PullRequestIconGroup } from "../models/pull-request-icon-group";

export class PullRequestLooks {
  private static readonly shownStates: readonly ReferenceState[] = [ReferenceState.Open, ReferenceState.Draft, ReferenceState.Merged, ReferenceState.Closed];

  public static groupsOf(items: readonly ChatPullRequest[]): readonly PullRequestIconGroup[] {
    const groups: PullRequestIconGroup[] = [];
    for (const state of PullRequestLooks.shownStates) {
      const count = items.filter(t => t.item.state === state).length;
      if (count > 0)
        groups.push(PullRequestLooks.groupOf(state, count));
    }
    return groups;
  }

  public static groupOf(state: ReferenceState, count: number): PullRequestIconGroup {
    return PullRequestLooks.lookOf(ReferenceKind.PullRequest, state, count);
  }

  public static openIssue(): PullRequestIconGroup {
    return PullRequestLooks.lookOf(ReferenceKind.Issue, ReferenceState.Open, 1);
  }

  public static labelOf(groups: readonly PullRequestIconGroup[]): string {
    return groups.map(t => Resources.formatPullRequestCount(t.state, t.count)).join(Resources.pullRequestCountSeparator);
  }

  private static lookOf(kind: ReferenceKind, state: ReferenceState, count: number): PullRequestIconGroup {
    const look = GitHubLooks.of(kind, state);
    if (Object.isNull(look))
      throw new PullRequestLookMissingException(state);
    return new PullRequestIconGroup(state, count, Resources.formatCssUrl(look.icon), Resources.formatLightDark(look.light.color, look.dark.color));
  }
}
