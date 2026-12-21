/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffLine, DiffLineKind, FileChangeSummary, FileEdit } from "@noldova/teamrun.protocol";

import { CardFile } from "../../../src/app/models/card-file";
import { ReplyFiles } from "../../../src/app/models/reply-files";
import { JoinedFiles } from "../../fixtures/joined-files.fixture";

describe("CardFile", () => {
  const kinds = ["update", "add, update", "update, delete", "update, delete, add", "add, delete, add", "delete, add", "delete, add, update",
    "update, move", "add, move", "move, delete", "update, move, update", "move, update, update"];
  const outlineOf = (files: readonly CardFile[]): readonly string[] =>
    files.map(({ edit }) => `${[...edit.earlierPaths, edit.path].join(" > ")} ${edit.kind} +${edit.additions} -${edit.deletions}`);

  it.each(kinds)("counts and names a file's changes %s the same with their lines, with only their counts and with some of each", names => {
    const lines = [new DiffLine(DiffLineKind.Added, "a")];
    const edits = names.split(", ").map(t => [new FileEdit("a.ts", t, lines)]);
    const counts = edits.map(t => t.map(u => FileChangeSummary.fromEdit(u)));
    const [full, counted, mixed] = [edits, counts, [...counts.slice(0, 1), ...edits.slice(1)]].map(t => outlineOf(CardFile.of(t)));

    expect([counted, mixed]).toEqual([full, full]);
  });

  it("names a file moved to a place its record doesn't tell as moved, unless a reply added or deleted it", () => {
    const kindOf = (...names: readonly string[]): string | undefined => CardFile.of(names.map(t => [new FileEdit("a.ts", t, [])]))[0]?.edit.kind;

    expect([kindOf("update", "move"), kindOf("move", "update"), kindOf("add", "move"), kindOf("move", "delete")]).toEqual(["move", "move", "add", "delete"]);
    expect([kindOf("add", "move", "update"), kindOf("update", "move", "delete"), kindOf("delete", "move", "add"), kindOf("delete", "move", "update")])
      .toEqual(["add", "delete", "add", "move"]);
  });

  it("knows each reply's rows of a file under the path the file had then", () => {
    const moved = JSON.stringify({ type: "update", move_path: "b.ts" });
    const steps = [JoinedFiles.edit("a.ts", "+a"), JoinedFiles.edit("a.ts", "", moved),
      JoinedFiles.edit("a.ts", "new\n", "add"), JoinedFiles.edit("b.ts", "+b")];
    const replies = steps.map((t, index) => ReplyFiles.of(JoinedFiles.replyOf(index + 1, "Done.", t)));

    const files = CardFile.of(replies.map(t => t.files));

    expect(outlineOf(files)).toEqual(["a.ts > b.ts move +2 -0", "a.ts add +1 -0"]);
    expect(files.map(t => replies.map(u => t.pathsIn(u)))).toEqual([[["a.ts"], ["b.ts"], [], ["b.ts"]], [[], [], ["a.ts"], []]]);
  });
});
