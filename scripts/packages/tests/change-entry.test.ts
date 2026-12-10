/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ChangeEntry } from "../change-entry.ts";
import { SetVersionException } from "../set-version.exception.ts";

const ENTRY = "### Fixed\n\n- **A fix:** it works.\n  It didn't before (#12).\n";

describe("ChangeEntry", () => {
  it("reads an entry file's section, its lines and the issue its name gives", () => {
    const entry = ChangeEntry.parse("changes/12.md", ENTRY);
    const second = ChangeEntry.parse("changes/12-docs.md", ENTRY);

    assert.deepEqual([entry.section, entry.lines, entry.issue, second.issue], ["Fixed", ["- **A fix:** it works.", "  It didn't before (#12)."], 12, 12]);
    assert.deepEqual(ChangeEntry.findings("changes/12.md", ENTRY), []);
  });

  it("takes only the Markdown files right under changes/ as entries, never its guide", () => {
    assert.deepEqual(["changes/12.md", "changes/README.md", "changes/12.txt", "changes/old/12.md", "docs/12.md"].map(t => ChangeEntry.isEntry(t)),
      [true, false, false, false, false]);
  });

  it("finds a name after no issue, an unknown or missing section, no gap, no entry and a second heading, each at its line", () => {
    assert.deepEqual(ChangeEntry.findings("changes/fix.md", ENTRY),
      ["changes/fix.md: is named after no issue; name it <issue>.md, or <issue>-<word>.md for a second entry of the same issue."]);
    assert.deepEqual(ChangeEntry.findings("changes/12.md", "### New\n\n- **A fix:** it works.\n"),
      ["changes/12.md:1: names no known section; its first line is \"### \" and one of Added, Changed, Deprecated, Removed, Fixed, Security."]);
    assert.deepEqual(ChangeEntry.findings("changes/12.md", "### Fixed\n- **A fix:** it works.\n"), [
      "changes/12.md:2: must be empty, between the section and the entry.",
      "changes/12.md:3: holds no entry; the entry's text starts \"- \" under the section."
    ]);
    assert.deepEqual(ChangeEntry.findings("changes/12.md", "### Fixed\n\n\n"), ["changes/12.md:3: holds no entry; the entry's text starts \"- \" under the section."]);
    assert.deepEqual(ChangeEntry.findings("changes/12.md", `${ENTRY}\n### Added\n\n- **More:** new.\n`), ["changes/12.md:6: is a heading; an entry file holds one section."]);
  });

  it("refuses to read an entry file with a finding, naming its first", () => {
    assert.throws(() => ChangeEntry.parse("changes/12.md", "- **A fix:** it works.\n"),
      new SetVersionException("changes/12.md:1: names no known section; its first line is \"### \" and one of Added, Changed, Deprecated, Removed, Fixed, Security."));
  });
});
