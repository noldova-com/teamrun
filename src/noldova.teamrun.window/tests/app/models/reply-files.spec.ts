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
    const back = new FileChangeSummary("/repo/back.ts", "update", 0, 0, true);
    const changesOf = (...files: readonly FileChangeSummary[]): boolean => ReplyFiles.of(reply.withFiles(files)).hasChanges;

    expect([ReplyFiles.of(reply).hasChanges, ReplyFiles.of(shortened).hasChanges, changesOf(back), changesOf()]).toEqual([true, true, false, false]);
  });

  it("finds a file whichever way its Windows path is written, and no other", () => {
    for (const files of [ReplyFiles.of(reply), ReplyFiles.of(shortened)]) {
      expect(["c:/Repo/a.ts", "/repo/build.log"].map(t => files.editsOf(t).map(u => u.path))).toEqual([["C:\\repo\\a.ts"], []]);
    }
  });
});
