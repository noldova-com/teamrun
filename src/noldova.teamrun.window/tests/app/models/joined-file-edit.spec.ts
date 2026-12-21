/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffLine, DiffLineKind, FileEdit } from "@noldova/teamrun.protocol";

import { JoinedFileEdit } from "../../../src/app/models/joined-file-edit";

describe("JoinedFileEdit", () => {
  it("takes the file's path and word, and knows where each later reply's lines start, but for replies without lines", () => {
    const edit = (...lines: readonly string[]): FileEdit => new FileEdit("a.ts", "update", lines.map(t => new DiffLine(DiffLineKind.Added, t)));

    const joined = new JoinedFileEdit(new FileEdit("b.ts", "move", [], ["a.ts"]), [edit(), edit("one", "two"), edit(), edit("three"), edit("four")]);

    expect([joined.path, joined.kind, joined.earlierPaths, joined.lines.map(t => t.text)]).toEqual(["b.ts", "move", ["a.ts"], ["one", "two", "three", "four"]]);
    expect([...joined.laterStarts]).toEqual([2, 3]);
  });
});
