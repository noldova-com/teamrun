/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FileChangeSummary, FileEdit } from "@noldova/teamrun.protocol";

import { JoinedFileEdit } from "../../../src/app/models/joined-file-edit";

describe("JoinedFileEdit", () => {
  const kinds = [["update"], ["add", "update"], ["update", "delete"], ["update", "delete", "add"], ["add", "delete", "add"],
    ["delete", "add"], ["delete", "add", "update"]];

  it.each(kinds.map(t => t.join(", ")))("counts and names a file's changes %s the same with their lines and with only their counts", names => {
    const edits = names.split(", ").map(t => new FileEdit("a.ts", t, []));

    const [full] = JoinedFileEdit.of(edits);
    const [counted] = JoinedFileEdit.of(edits.map(t => FileChangeSummary.fromEdit(t)));

    expect([counted?.path, counted?.kind, counted?.additions, counted?.deletions]).toEqual([full?.path, full?.kind, full?.additions, full?.deletions]);
  });
});
