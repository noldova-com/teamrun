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
    ["delete", "add"], ["delete", "add", "update"], ["update", "move"], ["add", "move"], ["move", "delete"], ["update", "move", "update"], ["move", "update", "update"]];

  it.each(kinds.map(t => t.join(", ")))("counts and names a file's changes %s the same with their lines and with only their counts", names => {
    const edits = names.split(", ").map(t => new FileEdit("a.ts", t, []));

    const [full] = JoinedFileEdit.of(edits);
    const [counted] = JoinedFileEdit.of(edits.map(t => FileChangeSummary.fromEdit(t)));

    expect([counted?.path, counted?.kind, counted?.additions, counted?.deletions]).toEqual([full?.path, full?.kind, full?.additions, full?.deletions]);
  });

  it("names a file moved by a later reply as moved, unless an earlier one added it", () => {
    const kindOf = (...names: readonly string[]): string | undefined => JoinedFileEdit.of(names.map(t => new FileEdit("a.ts", t, [])))[0]?.kind;

    expect([kindOf("update", "move"), kindOf("move", "update"), kindOf("add", "move"), kindOf("move", "delete")]).toEqual(["move", "move", "add", "delete"]);
    expect([kindOf("add", "move", "update"), kindOf("update", "move", "delete"), kindOf("delete", "move", "add"), kindOf("delete", "move", "update")])
      .toEqual(["add", "delete", "add", "move"]);
  });

  it("keeps where a file moved to, the last place when it moved twice, whichever replies edited it", () => {
    const edit = new FileEdit("a.ts", "update", []);
    const moves = ["b.ts", "c.ts"].map(t => new FileEdit("a.ts", "move", [], t));

    expect([[edit], [edit, ...moves.slice(0, 1), edit], [edit, ...moves, edit]].map(t => JoinedFileEdit.joined(t).map(u => [u.kind, u.movePath])))
      .toEqual([[["update", null]], [["move", "b.ts"]], [["move", "c.ts"]]]);
  });
});
