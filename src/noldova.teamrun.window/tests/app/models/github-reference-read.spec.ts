/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HostReference } from "@noldova/git.hosting.protocol";
import { LinkReference, LinkReferenceImage } from "@noldova/ui.components.angular";

import { GitHubReferenceRead } from "../../../src/app/models/github-reference-read";

describe("GitHubReferenceRead", () => {
  const reference = new HostReference("git-github", "octocat", "hello-world", 7);
  const pending = new LinkReference("octocat/hello-world#7", "Issue", new LinkReferenceImage("issue.svg"));
  const read = new LinkReference("octocat/hello-world#7", "Issue", new LinkReferenceImage("issue-open.svg"));

  it("shows its pending item from the start only when asked to", () => {
    const shown = new GitHubReferenceRead(reference, pending, true);
    const hidden = new GitHubReferenceRead(reference, pending, false);

    expect([shown.reference, shown.pending, shown.item(), hidden.item()]).toEqual([reference, pending, pending, null]);
  });

  it("shows the pending item when a read starts, and what that read found", () => {
    const item = new GitHubReferenceRead(reference, pending, false);

    const attempt = item.start();
    const started = item.item();
    const shown = item.show(attempt, read);

    expect([attempt, started, shown, item.item()]).toEqual([1, pending, true, read]);
  });

  it("ignores what a read found once a later read started or the read was stopped", () => {
    const item = new GitHubReferenceRead(reference, pending, true);
    const first = item.start();
    const second = item.start();

    const stale = item.show(first, read);
    item.stop();
    const stopped = item.show(second, read);

    expect([first, second, stale, stopped, item.item()]).toEqual([1, 2, false, false, null]);
  });

  it("keeps what an earlier read found while a later read runs, and shows the pending item again only after a stop", () => {
    const item = new GitHubReferenceRead(reference, pending, false);
    item.show(item.start(), read);

    item.start();
    const kept = item.item();
    item.stop();
    item.start();

    expect([kept, item.item()]).toEqual([read, pending]);
  });
});
