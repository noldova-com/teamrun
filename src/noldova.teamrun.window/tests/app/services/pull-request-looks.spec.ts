/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HostChanges, HostItem, HostPerson, HostReference, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";

import { ChatPullRequest } from "../../../src/app/models/chat-pull-request";
import { PullRequestLooks } from "../../../src/app/services/pull-request-looks";

describe("PullRequestLooks", () => {
  const itemOf = (number: number, state: ReferenceState): ChatPullRequest =>
    new ChatPullRequest(new HostItem(new HostReference("git-github", "noldova-com", "app", number), ReferenceKind.PullRequest, state, `Change ${number}`,
      `https://github.com/noldova-com/app/pull/${number}`, new HostPerson("dev", null, null), 1,
      state === ReferenceState.Merged || state === ReferenceState.Closed ? 2 : null, 0, new HostChanges(1, 1, 1, "b", "main", "a".repeat(40))),
      null, ReviewDecision.Waiting);

  it("groups pull requests by state, open, draft, merged and then closed, leaving out a state without one, and says each group's count", () => {
    const groups = PullRequestLooks.groupsOf([itemOf(1, ReferenceState.Closed), itemOf(2, ReferenceState.Draft), itemOf(3, ReferenceState.Draft),
      itemOf(4, ReferenceState.Open)]);

    expect(groups.map(t => [t.state, t.count])).toEqual([[ReferenceState.Open, 1], [ReferenceState.Draft, 2], [ReferenceState.Closed, 1]]);
    expect(groups.every(t => t.mask.startsWith("url(\"data:image/svg+xml") && t.color.startsWith("light-dark("))).toBe(true);
    expect(PullRequestLooks.labelOf(groups)).toBe("1 open pull request, 2 draft pull requests, 1 closed pull request");
  });

  it("draws a muted dot for a state GitHub has no pull request look for", () => {
    const group = PullRequestLooks.groupOf(ReferenceState.ClosedDone, 1);

    expect([group.mask.startsWith("url(\"data:image/svg+xml"), group.color]).toEqual([true, "var(--nol-text-muted)"]);
  });
});
