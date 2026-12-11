/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState, LinkReferenceTone, LinkReferenceWorkItemState
} from "@noldova/ui.components.angular";

import { ShownCardReferences } from "../../../src/app/services/shown-card-references";
import { FakeLinkReferenceSource } from "../../fixtures/fake-link-reference-source.fixture";

describe("ShownCardReferences", () => {
  const pullUrl = "https://github.com/octocat/hello-world/pull/42";
  const issueUrl = "https://github.com/octocat/hello-world/issues/7";
  const icon = new LinkReferenceImage("icon.svg");
  const mark = new LinkReferenceImage("mark.svg");
  const open = new LinkReferenceState("Open", new LinkReferenceColor("#1a7f37", "#dafbe1"), new LinkReferenceColor("#3fb950", "#033a16"));
  const active = new LinkReferenceWorkItemState("Active", new LinkReferenceTone("#0969DA", "#58A6FF"));
  const shown = new LinkReference("octocat/hello-world#42", "Pull request", icon, {
    mark, state: open, title: "Fix the greeting", location: "octocat/hello-world #42", workItemState: active, itemHref: pullUrl
  });
  const issue = new LinkReference("octocat/hello-world#7", "Issue", icon, { state: open, title: "Add a README", itemHref: issueUrl });

  it("gives the shown card's link its chip alone, with no card, and asks its source for every other link", () => {
    const references = new ShownCardReferences(new FakeLinkReferenceSource(new Map([[pullUrl, shown], [issueUrl, issue]])), pullUrl, shown);

    const chip = references.find(pullUrl, pullUrl)?.();

    expect([chip?.reference, chip?.kind, chip?.icon, chip?.mark, chip?.state, chip?.title, chip?.workItemState, chip?.location, chip?.itemHref, chip?.hasCard])
      .toEqual(["octocat/hello-world#42", "Pull request", icon, mark, open, "Fix the greeting", active, null, null, false]);
    expect(references.find(issueUrl, issueUrl)?.()).toBe(issue);
  });
});
