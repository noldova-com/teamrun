/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, FileChangeSummary, MessageDetail } from "@noldova/teamrun.protocol";

import { ReplyFiles } from "../../../src/app/models/reply-files";
import { JoinedFiles } from "../../fixtures/joined-files.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ReplyFiles", () => {
  const outputs = new MessageDetail(2, DetailKind.FileChange, "Changed files", {
    source: "workingTree", status: "completed", files: ["/repo/build.log", "/repo/chart.png"],
    changes: [{ path: "/repo/build.log", kind: "add", diff: "@@ -0,0 +1 @@\n+ok\n", commandOutput: true },
      { path: "/repo/chart.png", kind: "add", diff: "", commandOutput: true }]
  }, SampleData.timestamp);
  const reply = JoinedFiles.replyOf(1, "Done.", JoinedFiles.edit("C:\\repo\\a.ts", "@@ -1 +1,2 @@\n-one\n+two\n+three\n"), outputs);
  const shortened = reply.withFiles([new FileChangeSummary("C:\\repo\\a.ts", "update", 7, 4, true),
    new FileChangeSummary("/repo/build.log", "add", 1, 0, true, true), new FileChangeSummary("/repo/chart.png", "add", 0, 0, false, true)]);
  const outlineOf = (files: ReplyFiles): readonly string[] => files.counts.map(t => `${t.path} ${t.kind} +${t.additions} -${t.deletions}`);

  it("reads a reply's edits and the images its commands wrote, and leaves out the commands' other output", () => {
    expect(outlineOf(ReplyFiles.of(reply))).toEqual(["C:\\repo\\a.ts update +2 -1", "/repo/chart.png add +0 -0"]);
  });

  it("takes the counts a reply came with instead, by the same rule", () => {
    expect(outlineOf(ReplyFiles.of(shortened))).toEqual(["C:\\repo\\a.ts update +7 -4", "/repo/chart.png add +0 -0"]);
  });

  it("has changes only while a file isn't back in place", () => {
    const back = new FileChangeSummary("/repo/back.ts", "move", 0, 0, false, false, ["/repo/back.ts", "/repo/other.ts"]);
    const changesOf = (...files: readonly FileChangeSummary[]): boolean => ReplyFiles.of(reply.withFiles(files)).hasChanges;

    expect([ReplyFiles.of(reply).hasChanges, ReplyFiles.of(shortened).hasChanges, changesOf(back), changesOf()]).toEqual([true, true, false, false]);
  });

  it("reads the lines of several files in the order the reply changed them, a drawn picture's too", () => {
    const drawn = new MessageDetail(2, DetailKind.FileChange, "Changed files", { source: "workingTree", status: "completed",
      changes: [{ path: "/repo/chart.svg", kind: "add", diff: "@@ -0,0 +1 @@\n+<svg/>\n", commandOutput: true }] }, SampleData.timestamp);
    const files = ReplyFiles.of(JoinedFiles.replyOf(1, "Done.", JoinedFiles.edit("a.ts", "+one\n", "update", 1), drawn, JoinedFiles.edit("b.ts", "+two\n", "update", 3),
      JoinedFiles.edit("a.ts", "+three\n", "update", 4)));
    const linesOf = (...paths: readonly string[]): readonly string[] => files.linesOf(paths).map(t => t.text).filter(t => !t.startsWith("@@"));

    expect([linesOf("a.ts", "b.ts"), linesOf("b.ts", "chart.svg", "a.ts", "/repo/chart.svg"), linesOf("a.ts")])
      .toEqual([["one", "two", "three"], ["one", "<svg/>", "two", "three"], ["one", "three"]]);
  });

  it("finds a file whichever way its Windows path is written, and no other", () => {
    for (const files of [ReplyFiles.of(reply), ReplyFiles.of(shortened)]) {
      expect([["c:/Repo/a.ts"], ["/repo/other.ts"], []].map(t => files.linesOf(t).map(u => u.text))).toEqual([["@@ -1 +1,2 @@", "one", "two", "three"], [], []]);
    }
  });
});
