/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal } from "@angular/core";

import "@noldova/context.core";
import { LinkReference, LinkReferenceImage } from "@noldova/ui.components.angular";

import { GitHubHomeReferences } from "../../../src/app/services/github-home-references";
import { GitHubReferenceLinks } from "../../../src/app/services/github-reference-links";
import { FakeLinkReferenceSource } from "../../fixtures/fake-link-reference-source.fixture";

describe("GitHubHomeReferences", () => {
  const found: Signal<LinkReference | null> = signal(new LinkReference("octocat/hello-world#7", "Issue", new LinkReferenceImage("issue.svg")));
  const source = new FakeLinkReferenceSource("https://github.com/octocat/hello-world/issues/7", found);

  it("finds a link's reference through its source", () => {
    const references = new GitHubHomeReferences(source, "octocat/hello-world");

    expect([references.find("https://github.com/octocat/hello-world/issues/7", "#7"), references.find("https://example.com", "x")]).toEqual([found, null]);
  });

  it("reads a bare number in text as its home repository's, beside a full reference", () => {
    const references = new GitHubHomeReferences(source, "octocat/hello-world");
    const text = "See #7 and other/repo#8.";
    const matches = references.findText(text);

    expect([matches, matches.length, GitHubReferenceLinks.inText(text).length]).toEqual([GitHubReferenceLinks.inText(text, "octocat/hello-world"), 2, 1]);
  });
});
