/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DocsSectionLink } from "../docs-section-link.ts";
import { DocsSectionLinks } from "../docs-section-links.ts";

const SITE: string = "https://teamrun.noldova.dev/";

describe("The section links of the built docs site", () => {
  it("find their section on their own page, on another page and on the home page, with or without the page's trailing slash", () => {
    const links = new DocsSectionLinks(SITE);
    links.addLinks([new DocsSectionLink("/tools/", `${SITE}messages#urgent-messages`), new DocsSectionLink("/messages/", `${SITE}messages/#urgent-messages`),
      new DocsSectionLink("/messages/", `${SITE}#start`), new DocsSectionLink("/messages/", `${SITE}messages#caf%C3%A9`)]);
    links.addSections("/messages/", ["urgent-messages", "caf\u00e9"]);
    links.addSections("/", ["start"]);

    assert.deepEqual(links.findMissing(), []);
  });

  it("are named with their page when no page of the site has the section, or only another page has it", () => {
    const links = new DocsSectionLinks(SITE);
    links.addLinks([new DocsSectionLink("/tools/", `${SITE}messages#urgent-messages`), new DocsSectionLink("/tools/", `${SITE}messages#stop`)]);
    links.addSections("/tools/", ["stop"]);

    assert.deepEqual(links.findMissing(), [`/tools/ links to ${SITE}messages#urgent-messages, a section the built site doesn't have.`,
      `/tools/ links to ${SITE}messages#stop, a section the built site doesn't have.`]);
  });
});
