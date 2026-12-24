/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ProfileException } from "../profile.exception.ts";
import { ReleasedVersion } from "../released-version.ts";

const older = "a".repeat(40);
const newer = "b".repeat(40);
const releases = [
  { tag_name: "teamrun-0.0.9", body: `Signed.\n\nBuilt from noldova-com/teamrun at ${older}.` },
  { tag_name: "desktop-0.0.99", body: "" },
  { tag_name: "teamrun-0.0.37", body: `Signed.\n\nBuilt from noldova-com/teamrun at ${newer}.\n\nSource code.` }
];

describe("ReleasedVersion", () => {
  it("finds the last release by its number, not by the list's order", () => {
    assert.deepEqual(ReleasedVersion.find(releases, null), new ReleasedVersion("0.0.37", newer));
    assert.deepEqual(ReleasedVersion.find(releases.toReversed(), null), new ReleasedVersion("0.0.37", newer));
  });

  it("finds a named release", () => {
    assert.deepEqual(ReleasedVersion.find(releases, "0.0.9"), new ReleasedVersion("0.0.9", older));
  });

  it("says which release is missing, that there is none, and which one names no commit", () => {
    assert.throws(() => ReleasedVersion.find(releases, "0.0.8"), new ProfileException("There is no release of TeamRun 0.0.8."));
    assert.throws(() => ReleasedVersion.find({ message: "refused" }, null), new ProfileException("There is no TeamRun release to compare with."));
    assert.throws(() => ReleasedVersion.find([{ tag_name: "teamrun-0.1.0", body: null }], null),
      new ProfileException("The text of the release teamrun-0.1.0 doesn't name the commit it was built from."));
  });
});
