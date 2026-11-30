/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HostReference, ReferenceKind } from "@noldova/git.hosting.protocol";

import { GitHubReferenceLink } from "../../../src/app/models/github-reference-link";

describe("GitHubReferenceLink", () => {
  it("keeps its reference and kind, keyed by the reference's text in lower case", () => {
    const reference = new HostReference("git-github", "Octocat", "Hello-World", 7);
    const link = new GitHubReferenceLink(reference, ReferenceKind.Issue);

    expect([link.reference, link.kind, link.key]).toEqual([reference, ReferenceKind.Issue, "octocat/hello-world#7"]);
  });
});
