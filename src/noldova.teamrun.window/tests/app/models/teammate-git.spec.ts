/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FileState, GitStatus, StatusEntry } from "@noldova/git.protocol";

import { TeammateSourceState } from "../../../src/app/enums/teammate-source-state";
import { TeammateGit } from "../../../src/app/models/teammate-git";

describe("TeammateGit", () => {
  const clean = new GitStatus("main", null, null, [], false, "f1", null, null);
  const changed = new GitStatus("main", null, null, ["a.ts", "b.ts"].map(t => new StatusEntry(t, undefined, null, undefined, FileState.Modified, FileState.Unmodified,
    null, null, null, null)), false, "f2", null, null);

  it("keeps a teammate's folder state and status, with no failure by default", () => {
    const git = new TeammateGit(TeammateSourceState.Shown, "D:/repo", clean);

    expect([git.state, git.folder, git.status, git.failure, new TeammateGit(TeammateSourceState.Failed, null, null, "No access.").failure])
      .toEqual([TeammateSourceState.Shown, "D:/repo", clean, "", "No access."]);
  });

  it("counts its status's changes, none without a status, and starts reading", () => {
    expect([new TeammateGit(TeammateSourceState.Shown, "D:/repo", changed).changes, TeammateGit.reading.changes, TeammateGit.reading.state])
      .toEqual([2, 0, TeammateSourceState.Reading]);
  });
});
