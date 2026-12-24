/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  DetailKind, type DiffLine, DiffLineKind, FileChangeReader, FileChangeSummary, FileEdit, Message, MessageAuthor, MessageDetail, MessageStatus, Resources
} from "@noldova/teamrun.protocol";

@TestClass
export class FileChangeReaderTests {
  @TestMethod
  public mergesCodexChangesAndPreservesLineClassification(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { changes: [{ path: "a", kind: "update", diff: "--- a\n+++ b\n@@ h\n context\n-old\n+new\n+more\nplain\n" },
        { path: "b", kind: "{\"type\":\"update\",\"move_path\":\"d\"}" }, { path: "c" }, { path: "" }, "junk"] },
      { changes: [{ path: "a", diff: "+again" }] }, null, [], { changes: {} }
    ]));
    Assert.areEqual("a,d,c", edits.map(t => t.path).join(","));
    Assert.areEqual(3, edits[0]?.additions);
    Assert.areEqual(1, edits[0]?.deletions);
    Assert.areEqual("Meta,Meta,Meta,Context,Removed,Added,Added,Context,Added", edits[0]?.lines.map(t => t.kind).join(","));
    Assert.areEqual("context", edits[0]?.lines[3]?.text);
    Assert.isTrue(edits[0]?.hasDiff ?? false);
    Assert.isFalse(edits[1]?.hasDiff ?? true);
    Assert.areEqual("move", edits[1]?.kind);
    Assert.areEqual("update", edits[2]?.kind);
  }

  @TestMethod
  public leavesOutEachEditInsideItsDetailsScratchFolderAndKeepsTheRest(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { scratchRoot: "/data/scratch/c1", changes: [{ path: "/data/scratch/c1/probe.js", kind: "add", diff: "+x" }, { path: "/repo/a.ts", diff: "+a" },
        { path: "/data/scratch/c1", kind: "add" }, { path: "/data/scratch/c10/kept.js", diff: "+k" }] },
      { scratchRoot: "/data/scratch/c1", tool: "Write", input: { file_path: "/data/scratch/c1/deep/notes.md", content: "n" } },
      { scratchRoot: "C:\\Data\\Scratch\\c1", tool: "Write", input: { file_path: "c:/data/scratch/C1/run.ps1", content: "w" } },
      { scratchRoot: "C:\\Data\\Scratch\\c1", tool: "Write", input: { file_path: "C:\\Data\\b.ts", content: "b" } },
      { scratchRoot: 5, changes: [{ path: "/data/scratch/c1/other.js", diff: "+o" }] },
      { scratchRoot: "", tool: "Write", input: { file_path: "/data/scratch/c1/blank.js", content: "b" } },
      { changes: [{ path: "/data/scratch/c1/unmarked.js", diff: "+u" }] }
    ]));

    Assert.areEqual("/repo/a.ts,/data/scratch/c10/kept.js,C:\\Data\\b.ts,/data/scratch/c1/other.js,/data/scratch/c1/blank.js,/data/scratch/c1/unmarked.js",
      edits.map(t => t.path).join(","));
  }

  @TestMethod
  public keepsTheNewPathOfAMoveWhoseLaterChangesMergeIntoIt(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { changes: [{ path: "plan.md", kind: "{\"type\":\"update\",\"move_path\":\"docs/plan.md\"}", diff: "-a" }] },
      { changes: [{ path: "plan.md", diff: "+b" }] }
    ]));

    Assert.areEqual("docs/plan.md:move:plan.md:1:1", edits.map(t => `${t.path}:${t.kind}:${t.earlierPaths.join(">")}:${t.additions}:${t.deletions}`).join(","));
  }

  @TestMethod
  public callsAFileMovedWhateverTheOrderOfItsMovesAndEditsAndKeepsTheWordOfOneAddedFirst(): void {
    const changes: Readonly<Record<string, JsonValue>> = {
      edit: { path: "plan.md", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b" },
      move: { path: "plan.md", kind: { type: "update", move_path: "docs/plan.md" }, diff: "@@ -1 +1 @@\n-a\n+b" },
      add: { path: "plan.md", kind: "add", diff: "a\n" },
      delete: { path: "plan.md", kind: "delete", diff: "a\n" }
    };
    const read = (order: string): string => new FileChangeReader()
      .editsOf(FileChangeReaderTests.message(order.split(" ").map(t => ({ changes: [changes[t] ?? null] }))))
      .map(t => `${t.kind}:${t.path}:${t.additions}:${t.deletions}`).join(",");

    for (const order of ["edit move", "move edit", "move move"])
      Assert.areEqual("move:docs/plan.md:2:2", read(order));
    for (const order of ["edit edit move", "edit move edit", "move edit edit", "edit move move", "move edit move", "move move edit", "move move move"])
      Assert.areEqual("move:docs/plan.md:3:3", read(order));
    Assert.areEqual("update:plan.md:2:2", read("edit edit"));
    Assert.areEqual("update:plan.md:3:3", read("edit edit edit"));
    Assert.areEqual("add:docs/plan.md:2:1", read("add move"));
    Assert.areEqual("add:docs/plan.md:3:2", read("add edit move"));
    Assert.areEqual("move:docs/plan.md:1:2", read("delete move"));
    Assert.areEqual("move:docs/plan.md:1:2", read("move delete"));
  }

  @TestMethod
  public keepsAMoveThroughTheWorkingTreesComparisonWithAndWithoutItsWholeDiff(): void {
    const cut = Array.from({ length: Resources.maximumDiffLines }, (_, i) => ` line ${i}`).join("\n");
    const compared = (path: string, kind: JsonValue, diff: string): JsonValue => ({ status: "completed", source: "workingTree", changes: [{ path, kind, diff }] });
    const move = (path: string): JsonValue => ({ type: "update", move_path: `docs/${path}` });
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { changes: [{ path: "whole.md", kind: move("whole.md"), diff: "-a" }, { path: "cut.md", kind: move("cut.md"), diff: "-a" }, { path: "later.md", diff: "-a" }] },
      compared("whole.md", "update", "@@ -1 +1 @@\n-x\n+y\n"), compared("cut.md", "update", cut), compared("later.md", move("later.md"), cut)
    ]));

    Assert.areEqual("docs/whole.md:move:whole.md:1:1,docs/cut.md:move:cut.md:0:1,docs/later.md:move:later.md:0:1",
      edits.map(t => `${t.path}:${t.kind}:${t.earlierPaths.join(">")}:${t.additions}:${t.deletions}`).join(","));
  }

  @TestMethod
  public readsCodexKindsAndCountsANewOrDeletedFilesContentAsItsLines(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { changes: [
        { path: "new.ts", kind: { type: "add" }, diff: "one\ntwo\n\nfour\n" },
        { path: "stored.ts", kind: "{\"type\":\"add\"}", diff: "x" },
        { path: "gone.ts", kind: "{\"type\":\"delete\"}", diff: "a\nb\n" },
        { path: "moved.ts", kind: { type: "update", move_path: "to.ts" }, diff: "@@ -1 +1 @@\n-a\n+b\n\nMoved to: to.ts" },
        { path: "edited.ts", kind: "{\"type\":\"update\",\"move_path\":null}", diff: "@@ -1 +1 @@\n-a\n+b" },
        { path: "patch.diff", kind: "add", diff: "@@ -1 +1 @@\n-a\n+b\n" },
        { path: "list.yml", kind: "delete", diff: "- a\n- b\n\n- c\n" },
        { path: "plus.txt", kind: "add", diff: "+one\n+two" },
        { path: "empty.ts", kind: "add", diff: "" },
        { path: "number.ts", kind: { type: 5 } }, { path: "broken.ts", kind: "{type" }, { path: "list.ts", kind: [] }, { path: "other.ts", kind: { type: "rename" } }
      ] },
      { tool: "edit", toolCallId: "t1", changes: [{ path: "acp.ts", kind: "add", diff: "+one\n+two" }, { path: "removed.ts", kind: "delete", diff: "-a\n-b" }] },
      { source: "workingTree", changes: [{ path: "hunk.ts", kind: "add", diff: "@@ -0,0 +1 @@\n+one" }] }
    ]));

    Assert.areEqual("new.ts:add:4:0,stored.ts:add:1:0,gone.ts:delete:0:2,to.ts:move:1:1,edited.ts:update:1:1,patch.diff:add:3:0,list.yml:delete:0:4,"
      + "plus.txt:add:2:0,empty.ts:add:0:0,number.ts:update:0:0,broken.ts:update:0:0,list.ts:update:0:0,other.ts:rename:0:0,acp.ts:add:2:0,removed.ts:delete:0:2,"
      + "hunk.ts:add:1:0", edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual(",,,moved.ts,,,,,,,,,,,,", edits.map(t => t.earlierPaths.join(">")).join(","));
    Assert.areEqual("one|two||four", edits[0]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("a|b", edits[2]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("@@ -1 +1 @@|-a|+b", edits[5]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("- a|- b||- c", edits[6]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("+one|+two", edits[7]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("one|two", edits[13]?.lines.map(t => t.text).join("|"));
    Assert.isTrue(edits[0]?.hasDiff ?? false);
  }

  @TestMethod
  public readsClaudeToolsAndIgnoresUnsupportedPayloads(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "a", old_string: "one\ntwo", new_string: "uno" } },
      { tool: "Write", input: { file_path: "b", content: "a\nb\nc" } },
      { tool: "MultiEdit", input: { file_path: "c", edits: [{ old_string: "x", new_string: "y" }, 5, { new_string: "z" }] } },
      { tool: "MultiEdit", input: { file_path: "d" } },
      { tool: "Read", input: { file_path: "a" } }, { tool: "Bash", input: { command: "ls" } },
      { tool: "Edit", input: { file_path: " " } }, { tool: "Edit", input: "text" }, { toolUseId: "x" },
      { tool: "Edit", input: { file_path: "deleted", old_string: "gone" } }
    ]));
    Assert.areEqual("a:update:1:2,b:add:3:0,c:update:2:1,d:update:0:0,deleted:update:0:1", edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
  }

  @TestMethod
  public readsAClaudeEditOrWriteByItsResultsPatchWithItsRealLineNumbersAndByItsInputWithoutOne(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "a", old_string: "one", new_string: "uno" }, toolUseId: "t1" },
      { toolUseId: "t1", isError: false, patch: "@@ -40,3 +40,3 @@\n ctx\n-one\n+uno\n end" },
      { tool: "Write", input: { file_path: "b", content: "x\ny" }, toolUseId: "t2" },
      { toolUseId: "t2", isError: false, patch: "@@ -0,0 +1,2 @@\n+x\n+y" },
      { tool: "Write", input: { file_path: "c", content: "z" }, toolUseId: "t3" },
      { toolUseId: "t3", isError: false, patch: "@@ -1,1 +1,1 @@\n-old\n+z" },
      { tool: "Edit", input: { file_path: "d", old_string: "p", new_string: "q" }, toolUseId: "t4" },
      { tool: "NotebookEdit", input: { notebook_path: "e.ipynb", new_source: "n" }, toolUseId: "t5" },
      { toolUseId: "t5", patch: "@@ -1,1 +1,1 @@\n-m\n+n" },
      { tool: "Edit", input: { file_path: "f", old_string: "r", new_string: "s" }, toolUseId: 7 },
      { toolUseId: 7, patch: "@@ -9,1 +9,1 @@\n-r\n+s" }, { toolUseId: "t9", patch: 5 }
    ]));

    Assert.areEqual("a:update:1:1,b:add:2:0,c:update:1:1,d:update:1:1,e.ipynb:update:1:0,f:update:1:1",
      edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual("Meta:@@ -40,3 +40,3 @@|Context:ctx|Removed:one|Added:uno|Context:end", edits[0]?.lines.map(t => `${t.kind}:${t.text}`).join("|"));
    Assert.areEqual("Removed:p|Added:q", edits[3]?.lines.map(t => `${t.kind}:${t.text}`).join("|"));
    Assert.areEqual("Added:n", edits[4]?.lines.map(t => `${t.kind}:${t.text}`).join("|"));
    Assert.areEqual("Removed:r|Added:s", edits[5]?.lines.map(t => `${t.kind}:${t.text}`).join("|"));
  }

  @TestMethod
  public readsAClaudeNotebookEditAsItsNotebookWithTheCellsNewSourceAdded(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "NotebookEdit", input: { notebook_path: "/elsewhere/n.ipynb", cell_id: "c1", new_source: "import os\nprint(1)", edit_mode: "replace" } },
      { tool: "NotebookEdit", input: { notebook_path: "inside.ipynb", new_source: "x = 1", cell_type: "code", edit_mode: "insert" } },
      { tool: "NotebookEdit", input: { notebook_path: "deleted.ipynb", cell_id: "c2", new_source: "not added", edit_mode: "delete" } },
      { tool: "NotebookEdit", input: { notebook_path: "unsourced.ipynb" } },
      { tool: "NotebookEdit", input: { file_path: "wrong.ipynb", new_source: "x" } }, { tool: "NotebookEdit", input: { notebook_path: " ", new_source: "x" } },
      { tool: "Edit", input: { notebook_path: "edit.ipynb", new_string: "x" } }
    ]));

    Assert.areEqual("/elsewhere/n.ipynb:update:2:0,inside.ipynb:update:1:0,deleted.ipynb:update:0:0,unsourced.ipynb:update:0:0",
      edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual("import os|print(1)", edits[0]?.lines.map(t => t.text).join("|"));
  }

  @TestMethod
  public showsAFileTheWorkingTreeComparedOnceByItsDiffInPlaceOfTheToolCallsLines(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "/repo/src/distance.js", old_string: "km * KM_PER_MILE", new_string: "km / KM_PER_MILE" }, toolUseId: "t1" },
      { tool: "Write", input: { file_path: "/repo/notes.md", content: "one" }, toolUseId: "t2" },
      { tool: "Edit", input: { file_path: "/repo/kept.js", old_string: "a", new_string: "b" }, toolUseId: "t3" },
      { files: ["/repo/src/distance.js", "/repo/notes.md"], status: "completed", source: "workingTree", changes: [
        { path: "/repo/src/distance.js", kind: "update",
          diff: "@@ -1,3 +1,3 @@\n export function toMiles(km) {\n-  return km * KM_PER_MILE;\n+  return km / KM_PER_MILE;\n }\n" },
        { path: "/repo/notes.md", kind: "update", diff: "@@ -1 +1 @@\n-zero\n+one\n" }
      ] },
      { files: ["/repo/notes.md"], status: "completed", source: "workingTree", changes: [{ path: "/repo/notes.md", kind: "update", diff: "@@ -2,0 +2 @@\n+two\n" }] }
    ]));

    Assert.areEqual("/repo/src/distance.js:update:1:1,/repo/notes.md:update:2:1,/repo/kept.js:update:1:1",
      edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual("Meta,Context,Removed,Added,Context", edits[0]?.lines.map(t => t.kind).join(","));
    Assert.areEqual("@@ -1,3 +1,3 @@|export function toMiles(km) {|  return km * KM_PER_MILE;|  return km / KM_PER_MILE;|}", edits[0]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("@@ -1 +1 @@|zero|one|@@ -2,0 +2 @@|two", edits[1]?.lines.map(t => t.text).join("|"));
  }

  @TestMethod
  public leavesOutOfTheCardTheFilesTheRepliesCommandsSentTheirOutputToAndKeepsThemAmongItsEdits(): void {
    const message = FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "/repo/log.txt", old_string: "a", new_string: "b" }, toolUseId: "t1" },
      { files: ["/repo/build.log", "/repo/src.ts"], status: "completed", source: "workingTree", changes: [
        { path: "/repo/build.log", kind: "add", diff: "@@ -0,0 +1 @@\n+ok\n", commandOutput: true },
        { path: "/repo/src.ts", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n", commandOutput: false },
        { path: "/repo/log.txt", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n", commandOutput: true }
      ] },
      { files: ["/tmp/test.log"], status: "completed", source: "workingTree",
        changes: [{ path: "/tmp/test.log", kind: "add", diff: String.empty, commandOutput: true }] }
    ]);

    Assert.areEqual("/repo/log.txt:update|/repo/build.log:add|/repo/src.ts:update|/tmp/test.log:add",
      new FileChangeReader().editsOf(message).map(t => `${t.path}:${t.kind}`).join("|"));
    Assert.areEqual("/repo/log.txt:update:1:1|/repo/src.ts:update:1:1",
      new FileChangeReader().editedFilesOf(message).map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join("|"));
    Assert.areEqual("/repo/build.log:add|/tmp/test.log:add", new FileChangeReader().commandOutputsOf(message).map(t => `${t.path}:${t.kind}`).join("|"));
  }

  @TestMethod
  public gathersTheEditsOfEachFileInTheirOrderWhicheverWayAWindowsPathIsWritten(): void {
    const edits = ["/repo/a.ts", "C:\\repo\\b.ts", "/repo/a.ts", "/repo/A.ts", "c:/Repo/b.ts"].map((t, index) => new FileEdit(t, `edit ${index}`, []));

    const trails = new FileChangeReader().trailsOf(edits.map(t => [t]));

    Assert.areEqual("edit 0, edit 2|edit 1, edit 4|edit 3", trails.map(t => t.changes.map(u => u.kind).join(", ")).join("|"));
    Assert.areEqual(0, new FileChangeReader().trailsOf([]).length);
    Assert.isTrue(new FileChangeReader().isSameFile("C:\\repo\\b.ts", "c:/Repo/b.ts"));
    Assert.isFalse(new FileChangeReader().isSameFile("/repo/a.ts", "/repo/A.ts"));
  }

  @TestMethod
  public keepsTheToolCallsLinesForAFileTheWorkingTreeComparedWithoutItsWholeDiff(): void {
    const cut = Array.from({ length: Resources.maximumDiffLines }, (_, i) => i === 0 ? "@@ -1,500 +1,500 @@" : ` line ${i}`).join("\n");
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "/repo/large.js", old_string: "a", new_string: "b" }, toolUseId: "t1" },
      { tool: "Edit", input: { file_path: "/repo/long.js", old_string: "c", new_string: "d" }, toolUseId: "t2" },
      { files: ["/repo/large.js", "/repo/long.js"], status: "completed", source: "workingTree", changes: [
        { path: "/repo/large.js", kind: "update", diff: null },
        { path: "/repo/long.js", kind: "update", diff: cut }
      ] },
      { files: ["/repo/long.js"], status: "completed", source: "workingTree", changes: [{ path: "/repo/long.js", kind: "update", diff: "@@ -9 +9 @@\n-c\n+d\n" }] }
    ]));

    Assert.areEqual("/repo/large.js:update:1:1,/repo/long.js:update:1:1",
      edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual("a|b", edits[0]?.lines.map(t => t.text).join("|"));
    Assert.areEqual("@@ -9 +9 @@|c|d", edits[1]?.lines.map(t => t.text).join("|"));
  }

  @TestMethod
  public matchesAToolCallsWindowsPathToTheWorkingTreesWhateverItsCaseAndSeparators(): void {
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { tool: "Edit", input: { file_path: "c:/Repo/src/Distance.js", old_string: "a", new_string: "b" }, toolUseId: "t1" },
      { files: ["C:\\repo\\src\\distance.js"], status: "completed", source: "workingTree", changes: [
        { path: "C:\\repo\\src\\distance.js", kind: "update", diff: "@@ -1 +1 @@\n-a\n+b\n" }
      ] }
    ]));

    Assert.areEqual("C:\\repo\\src\\distance.js:update:1:1", edits.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual("@@ -1 +1 @@|a|b", edits[0]?.lines.map(t => t.text).join("|"));
  }

  @TestMethod
  @TestData({ changes: [{ path: "a", kind: "add", diff: "+one" }, { path: "b", kind: { type: "update", move_path: "c" }, diff: "-x\n+y" }] })
  @TestData({ changes: [{ path: "a", kind: { type: "update", move_path: "b" }, diff: null }, { path: "b", kind: { type: "update", move_path: "a" }, diff: null }] })
  @TestData({ source: "workingTree", changes: [{ path: "a", kind: "update", diff: "+one\n" }, { path: "d", kind: { type: "update", move_path: "./d" }, diff: "x" }] })
  @TestData({ tool: "Write", input: { file_path: "a", content: "one\ntwo" } })
  @TestData({ tool: "Read", input: { file_path: "a" } })
  @TestData({ tool: "MultiEdit", input: { file_path: "a", edits: [{ old_string: "x", new_string: "y" }] } })
  @TestData({ tool: "NotebookEdit", input: { notebook_path: "a.ipynb", new_source: "x" } })
  @TestData({ tool: "Edit", toolUseId: "t1", patch: "@@ -1 +1 @@\n-x\n+y", input: { file_path: "a", old_string: "x", new_string: "y" } })
  @TestData({ tool: "Read", toolUseId: "t1", patch: "@@ -1 +1 @@\n-x\n+y", input: { file_path: "a" } })
  @TestData({ changes: [
    { path: "d", kind: { type: "update", move_path: "d" }, diff: "-x\n+y" },
    { path: "e", kind: { type: "update", move_path: "e" }, diff: null }
  ] })
  public findsTheSamePathsWithoutTheChangesLinesAsWithThem(payload: JsonObject): void {
    const { details } = FileChangeReaderTests.message([payload]);

    const paths = new FileChangeReader().pathsIn(details);

    Assert.areEqual(new FileChangeReader().editsIn(details).flatMap(t => [...t.earlierPaths, t.path]).join("|"), paths.join("|"));
  }

  @TestMethod
  public readsSomeOfAReplysDetailsLikeTheWholeReply(): void {
    const message = FileChangeReaderTests.message([
      { changes: [{ path: "a", kind: "add", diff: "+one" }] },
      { tool: "Edit", input: { file_path: "a", old_string: "one", new_string: "two" } },
      { changes: [{ path: "b", kind: "update", diff: "-x\n+y" }] }
    ]);

    const some = new FileChangeReader().editsIn(message.details.slice(0, 2));

    Assert.areEqual("a:add:2:1", some.map(t => `${t.path}:${t.kind}:${t.additions}:${t.deletions}`).join(","));
    Assert.areEqual(JSON.stringify(new FileChangeReader().editsOf(message)), JSON.stringify(new FileChangeReader().editsIn(message.details)));
  }

  @TestMethod
  public countsWhatTheFilesCardListsWithTheFilesCommandsOnlyWroteTheirOutputToMarkedLast(): void {
    const message = FileChangeReaderTests.message([
      { source: "workingTree", changes: [{ path: "build.log", kind: "add", diff: "@@ -0,0 +1,2 @@\n+a\n+b\n", commandOutput: true },
        { path: "a.ts", kind: "update", diff: "@@ -1 +1 @@\n-x\n+y\n" }] },
      { changes: [{ path: "b.ts", kind: "delete", diff: "one\ntwo\n" }] }
    ]);

    const files = new FileChangeReader().summariesIn(message.details);

    Assert.areEqual("a.ts:update:1:1:true:false,b.ts:delete:0:2:true:false,build.log:add:2:0:true:true",
      files.map(t => [t.path, t.kind, t.additions, t.deletions, t.hasDiff, t.commandOutput].join(":")).join(","));
  }

  @TestMethod
  public findsTheStepsThatChangedAFileAndTheResultsThatHoldTheirPatches(): void {
    const { details } = FileChangeReaderTests.message([
      { tool: "Edit", toolUseId: "e1", input: { file_path: "C:\\repo\\a.ts", old_string: "x", new_string: "y" } },
      { tool: "Read", toolUseId: "r1", input: { file_path: "a.ts" } },
      { toolUseId: "e1", patch: "@@ -1 +1 @@\n-x\n+y" },
      { toolUseId: "r1", patch: "@@ -1 +1 @@" },
      { changes: [{ path: "c:/Repo/A.ts", diff: "+z" }, { path: "b.ts", diff: "+z" }] },
      { toolUseId: "e1" },
      { changes: [{ path: "b.ts", diff: "+w" }] },
      "junk"
    ]);
    const reader = new FileChangeReader();

    Assert.areEqual("0,2,4,6", reader.sequencesOf(details).join(","));
    Assert.areEqual("0,2,4", reader.sequencesOf(details, "c:/repo/a.ts").join(","));
    Assert.areEqual("4,6", reader.sequencesOf(details, "b.ts").join(","));
    Assert.areEqual(String.empty, reader.sequencesOf(details, "none.ts").join(","));
  }

  @TestMethod
  public findsAMovedFilesStepsWhereverItWasThenAndLeavesOutThoseOfAFileAddedAtItsOldPath(): void {
    const { details } = FileChangeReaderTests.message(["edit a", "a>b", "add a", "edit b", "edit a"].map(t => FileChangeReaderTests.step(t)));
    const reader = new FileChangeReader();

    Assert.areEqual("0,1,3", reader.sequencesOf(details, "b").join(","));
    Assert.areEqual("2,4", reader.sequencesOf(details, "a").join(","));
  }

  @TestMethod
  public keepsOneRowForAFileWhateverHappenedToItInOneReplyAndInJoinedOnes(): void {
    const table: readonly (readonly [string, string])[] = [
      ["a>b, edit b", "b move +1 -1"],
      ["a>b, b>c", "c move +0 -0"],
      ["edit a, a>b, edit b", "b move +2 -2"],
      ["edit a, a*>b, b>c, edit c", "c move +3 -3"],
      ["a>b, edit a", "b move +1 -1"],
      ["a>b, a>b", "b move +0 -0"],
      ["add a, a>b", "b add +1 -0"],
      ["add a, a>b, edit b, b>c", "c add +2 -1"],
      ["a>b, b>a", ""],
      ["a>b, b>a, a>b", "b move +0 -0"],
      ["a>b, edit b, b>a", "a update +1 -1"],
      ["edit a, a>b, b>a", "a update +1 -1"],
      ["a>b, add a", "b move +0 -0, a add +1 -0"],
      ["a>b, add a, edit a, edit b", "b move +1 -1, a add +2 -1"],
      ["a>b, add a, b>c, a>b", "c move +0 -0, b add +1 -0"],
      ["a>b, add a, b>a", "a update +1 -0"],
      ["a>b, delete b", "b delete +0 -1"],
      ["add a, a>b, delete b", "b delete +1 -1"],
      ["edit a, delete a", "a delete +1 -2"],
      ["delete a, add a", "a update +1 -1"],
      ["delete a, add a, a>b", "b add +1 -1"],
      ["edit a, delete a, add a", "a update +2 -2"],
      ["edit b, a>b, b>c", "c move +1 -1"],
      ["edit b, a>b, b>a", "a update +1 -1"],
      ["a>b, add a, delete a", "b move +0 -0, a delete +1 -1"],
      ["a>b, add a, a>c, delete c", "b move +0 -0, c delete +1 -1"],
      ["a>b, edit b, add a, edit a, delete a", "b move +1 -1, a delete +2 -2"],
      ["delete b, a>b", "b move +0 -1"],
      ["edit b, a>b", "b move +1 -1"],
      ["edit b, add t, t>b", "b update +2 -1"],
      ["add b, add t, t>b", "b add +2 -0"],
      ["edit a, edit b, a>t, b>a, t>b", "b move +1 -1, a move +1 -1"],
      ["C:\\r\\a.ts>C:\\r\\b.ts, edit c:/R/B.ts", "C:\\r\\b.ts move +1 -1"],
      ["C:\\r\\a.ts>C:\\r\\A.ts, edit C:\\r\\A.ts", "C:\\r\\A.ts move +1 -1"]
    ];
    const reader = new FileChangeReader();
    const rowsOf = (files: readonly (FileEdit | FileChangeSummary)[]): string =>
      files.map(t => `${t.path} ${t.kind} +${t.additions} -${t.deletions}`).join(", ");
    const totalsOf = (groups: readonly (readonly (FileEdit | FileChangeSummary)[])[]): string => reader.trailsOf(groups).map(t =>
      `${t.path} ${t.kind} +${t.counted.reduce((sum, u) => sum + u.additions, 0)} -${t.counted.reduce((sum, u) => sum + u.deletions, 0)}`).join(", ");

    for (const [sequence, expected] of table) {
      const payloads = sequence.split(", ").map(t => FileChangeReaderTests.step(t));
      const editsOf = (some: readonly JsonValue[]): readonly FileEdit[] => reader.followedFilesOf(FileChangeReaderTests.message(some));
      Assert.areEqual(expected, rowsOf(reader.editsOf(FileChangeReaderTests.message(payloads))), sequence);
      Assert.areEqual(expected, rowsOf(reader.summariesIn(FileChangeReaderTests.message(payloads).details).filter(t => !t.isBackInPlace)), sequence);
      const halves = payloads.slice(1).map((_, index) => [payloads.slice(0, index + 1), payloads.slice(index + 1)]);
      const splits = [payloads.map(t => [t]), ...halves].map(t => t.map(u => editsOf(u)));
      for (const [index, replies] of splits.entries()) {
        Assert.areEqual(expected, totalsOf(replies), `${sequence}, split ${index}`);
        Assert.areEqual(expected, totalsOf(replies.map(t => t.map(u => FileChangeSummary.fromEdit(u)))), `${sequence}, counts, split ${index}`);
      }
    }
  }

  @TestMethod
  public appliesTheMovesOfOneStepTogetherWhateverTheOrderItListsThemIn(): void {
    const move = (path: string, to: string): JsonValue => ({ path, kind: { type: "update", move_path: to }, diff: "" });
    const read = (...changes: readonly JsonValue[]): string => new FileChangeReader().editsOf(FileChangeReaderTests.message([
      { changes: [{ path: "a", diff: "+a" }, { path: "b", diff: "+b\n+b" }] }, { changes }])).map(t => `${t.path} ${t.kind} +${t.additions}`).join(", ");

    Assert.areEqual("b move +1, c move +2", read(move("a", "b"), move("b", "c")));
    Assert.areEqual("b move +1, a move +2", read(move("a", "b"), move("b", "a")));
    Assert.areEqual("c move +1, b update +2", read(move("a", "b"), move("a", "c")));
  }

  @TestMethod
  public leavesOutTheHalvesOfAMoveTheWorkingTreeReportsAsADeletedAndAnAddedFile(): void {
    const compared = (path: string, kind: string, diff: string): JsonValue => ({ status: "completed", source: "workingTree", changes: [{ path, kind, diff }] });
    const read = (first: string): string => new FileChangeReader().editsOf(FileChangeReaderTests.message([FileChangeReaderTests.step(first),
      FileChangeReaderTests.step("a*>b"), compared("a", "delete", "@@ -1 +0,0 @@\n-x\n"), compared("b", "add", "@@ -0,0 +1,3 @@\n+x\n+y\n+z\n")]))
      .map(t => `${t.path} ${t.kind} +${t.additions} -${t.deletions}`).join(", ");

    Assert.areEqual("b move +2 -2", read("edit a"));
    Assert.areEqual("b add +3 -0", read("add a"));
  }

  @TestMethod
  public leavesOutAMoveInsideTheScratchFolderAndKeepsOneIntoOrOutOfIt(): void {
    const move = (path: string, to: string): JsonValue => ({ scratchRoot: "/s", changes: [{ path, kind: { type: "update", move_path: to }, diff: "" }] });
    const edits = new FileChangeReader().editsOf(FileChangeReaderTests.message([move("/s/a", "/s/b"), move("/s/c", "/repo/c"), move("/repo/d", "/s/d")]));

    Assert.areEqual("/repo/c,/s/d", edits.map(t => t.path).join(","));
  }

  @TestMethod
  public tellsByItsPayloadWhetherADetailMayChangeAFile(): void {
    const reader = new FileChangeReader();

    const some = [{ changes: [] }, { toolUseId: "e1", patch: "@@ -1 +1 @@" }, { tool: "Edit", input: { file_path: "a.ts" } },
      { tool: "NotebookEdit", input: { notebook_path: "a.ipynb" } }].map(t => reader.mayChangeFiles(t));
    const none = [null, "junk", { command: "npm test", output: "ok" }, { tool: "Bash", input: { command: "npm test" } }, { tool: "Bash", input: "npm test" }]
      .map(t => reader.mayChangeFiles(t));

    Assert.areEqual("true,true,true,true", some.join(","));
    Assert.areEqual("false,false,false,false,false", none.join(","));
  }

  @TestMethod
  public countsTheLinesOfAGitDiffAsGitDoesWhenTheirTextStartsLikeAFileHeader(): void {
    const query = ["diff --git a/query.sql b/query.sql", "index c2c61ef..491ed3a 100644", "--- a/query.sql", "+++ b/query.sql",
      "@@ -1,5 +1,5 @@", "--- first", "---", "+++ first", "+++", " line 3", " line 4", " line 5",
      "@@ -11,8 +11,8 @@ line 10", " line 11", " line 12", " line 13", "-++index;", "-++ b/fake", "+--index;", "+-- a/fake", " line 16", " line 17", " line 18",
      "@@ -27,4 +27,4 @@ line 26", " line 27", " line 28", " line 29", "---- last", "++++ last"];
    const two = ["diff --git a/two.sql b/two.sql", "index 55995aa..d58adb9 100644", "--- a/two.sql", "+++ b/two.sql",
      "@@ -1,2 +1,3 @@", " keep", "--- total", "+++ total", "++++", "\\ No newline at end of file"];

    Assert.areEqual("5:5", FileChangeReaderTests.countsOf(query.join("\n")));
    Assert.areEqual("2:1", FileChangeReaderTests.countsOf(two.join("\n")));
    Assert.areEqual("7:6", FileChangeReaderTests.countsOf([...query, ...two, String.empty].join("\n")));
    Assert.areEqual([...query, ...two].filter(t => /^(?:@@ |--- a\/|\+\+\+ b\/)/u.test(t)).join("|"),
      FileChangeReaderTests.linesOf([...query, ...two].join("\n")).filter(t => t.kind === DiffLineKind.Meta).map(t => t.text).join("|"));
    Assert.areEqual("-- first|--|++index;|++ b/fake|--- last|-- total",
      FileChangeReaderTests.linesOf([...query, ...two].join("\n")).filter(t => t.kind === DiffLineKind.Removed).map(t => t.text).join("|"));
  }

  @TestMethod
  public takesALineInsideAHunkByItsFirstCharacterWhereverItStands(): void {
    const texts = ["++", "--", "+++", "---", "++index;", "--index;", "++ b/a.sql", "-- a/a.sql", "+++ b/a.sql", "--- a/a.sql", "@@ -1 +1 @@"];
    const hunk = (at: number, line: string): readonly string[] => [`@@ -10,${line.startsWith("-") ? 3 : 2} +10,${line.startsWith("+") ? 3 : 2} @@`,
      ...[" one", " two"].toSpliced(at, 0, line)];
    const file = (at: number, line: string): readonly string[] => ["--- a/a.sql", "+++ b/a.sql", ...hunk(at, line), ...hunk(at, line)];

    for (const text of texts)
      for (const at of [0, 1, 2]) {
        const added = [...file(at, `+${text}`), ...file(at, `+${text}`)].join("\n");
        const removed = [...file(at, `-${text}`), ...file(at, `-${text}`)].join("\n");
        Assert.areEqual("4:0", FileChangeReaderTests.countsOf(added), `+${text} at ${at}`);
        Assert.areEqual("0:4", FileChangeReaderTests.countsOf(removed), `-${text} at ${at}`);
        for (const diff of [added, removed]) {
          Assert.areEqual(8, FileChangeReaderTests.linesOf(diff).filter(t => t.kind === DiffLineKind.Meta).length);
          Assert.areEqual(4, FileChangeReaderTests.linesOf(diff).filter(t => t.text === text && t.kind !== DiffLineKind.Meta).length);
        }
      }
  }

  @TestMethod
  public countsSuchLinesWithoutAHunkOrItsLineCountsAndAfterCountsThatDontFit(): void {
    const cases: readonly (readonly [string, readonly string[], string])[] = [
      ["1:1", ["--- total", "+++ sum"], "Removed,Added"],
      ["2:2", ["---", "--- a", "+++ b", "+++"], "Removed,Removed,Added,Added"],
      ["1:1", ["@@", "--- total", "+++ sum", " end"], "Meta,Removed,Added,Context"],
      ["1:1", ["@@ -1 +1 @@", "--- total", "+++ sum"], "Meta,Removed,Added"],
      ["2:2", ["@@", "-a", "+b", "--- a/b", "+++ b/b", "@@", "-a", "+b"], "Meta,Removed,Added,Meta,Meta,Meta,Removed,Added"],
      ["1:1", ["@@ -1 +1 @@", "--- total", "\\ No newline at end of file", "+++ sum", "\\ No newline at end of file"], "Meta,Removed,Context,Added,Context"],
      ["1:1", ["@@ -1,3 +1,3 @@", " a", "", "--- total", "+++ sum", "--- a/b", "+++ b/b", "@@ -0,0 +0,0 @@"], "Meta,Context,Removed,Added,Meta,Meta,Meta"],
      ["2:2", ["@@ -1 +1 @@", "-a", "+b", "--- c", "+++ d"], "Meta,Removed,Added,Removed,Added"],
      ["2:2", ["@@ -1 +1 @@", "--- old", "+++ new", "@@ -5 +5 @@", "-a", "+b"], "Meta,Removed,Added,Meta,Removed,Added"],
      ["2:2", ["@@ -1,2 +1,2 @@", " keep", "--- old", "+++ new", "@@ -5,1 +5,1 @@", "-a", "+b"], "Meta,Context,Removed,Added,Meta,Removed,Added"],
      ["2:2", ["@@ -1 +1 @@", "-a", "+b", "--- old", "+++ new", "@@ -5 +5 @@", "-a", "+b"], "Meta,Removed,Added,Meta,Meta,Meta,Removed,Added"],
      ["2:2", ["@@ -1,9 +1,9 @@", "-a", "+b", "@@ -20 +20 @@", "--- c", "+++ d"], "Meta,Removed,Added,Meta,Removed,Added"]
    ];

    for (const [counts, lines, kinds] of cases) {
      Assert.areEqual(counts, FileChangeReaderTests.countsOf(lines.join("\n")), lines.join("|"));
      Assert.areEqual(kinds, FileChangeReaderTests.linesOf(lines.join("\n")).map(t => t.kind).join(","), lines.join("|"));
    }
  }

  @TestMethod
  public countsALineOfAMergesCombinedDiffOnceWhicheverParentsItDiffersFrom(): void {
    const hunk = ["@@@ -1,5 -1,5 +1,5 @@@ total", "  keep", "- one", " -two", "--both", "+ from two", " +from one", "++new", "  end"];
    const kinds = "Meta,Context,Removed,Removed,Removed,Added,Added,Added,Context";
    const cases: readonly (readonly [string, readonly string[], string])[] = [
      ["3:3", ["--- a/a.sql", "+++ b/a.sql", ...hunk], `Meta,Meta,${kinds}`],
      ["3:3", ["--- a/old.sql", "--- a/a.sql", "+++ b/a.sql", ...hunk], `Meta,Meta,Meta,${kinds}`],
      ["6:6", ["--- a/a.sql", "+++ b/a.sql", ...hunk, "--- a/b.sql", "--- a/b.sql", "+++ b/b.sql", ...hunk], `Meta,Meta,${kinds},Meta,Meta,Meta,${kinds}`],
      ["1:1", ["@@@ -1 -1 +1 @@@", "--- a", "+++ b", "@@@ -5,0 -5,0 +5,0 @@@"], "Meta,Removed,Added,Meta"],
      ["1:2", ["--- a/a", "--- a/a", "--- a/a", "+++ b/a", "@@@@ -1,3 -1,3 -1,3 +1,2 @@@@", "---- x", "- -y", "   ", "+ +z"],
        "Meta,Meta,Meta,Meta,Meta,Removed,Removed,Context,Added"],
      ["1:1", ["@@@", "- a", "\\ No newline at end of file", " +b"], "Meta,Removed,Context,Added"],
      ["1:1", ["@@@ -1 +1 @@@", "--a", "++b"], "Meta,Removed,Added"],
      ["2:1", ["@@@ -1 -1 +1 @@@", "--a", "++b", "--- a/b", "+++ b/b", "@@ -0,0 +1 @@", "+c"], "Meta,Removed,Added,Meta,Meta,Meta,Added"]
    ];

    for (const [counts, lines, expected] of cases) {
      Assert.areEqual(counts, FileChangeReaderTests.countsOf(lines.join("\n")), lines.join("|"));
      Assert.areEqual(expected, FileChangeReaderTests.linesOf(lines.join("\n")).map(t => t.kind).join(","), lines.join("|"));
    }
    const comments = Array.from({ length: 100_000 }, () => "--- comment");
    Assert.areEqual("0:100000", FileChangeReaderTests.countsOf(comments.join("\n")));
    Assert.areEqual("@@@ -1,5 -1,5 +1,5 @@@ total|keep|one|two|both|from two|from one|new|end",
      FileChangeReaderTests.linesOf(hunk.join("\n")).map(t => t.text).join("|"));
  }

  private static linesOf(diff: string): readonly DiffLine[] {
    return new FileChangeReader().editsOf(FileChangeReaderTests.message([{ changes: [{ path: "a.sql", kind: "update", diff }] }])).flatMap(t => t.lines);
  }

  private static countsOf(diff: string): string {
    return new FileChangeReader().editsOf(FileChangeReaderTests.message([{ changes: [{ path: "a.sql", kind: "update", diff }] }]))
      .map(t => `${t.additions}:${t.deletions}`).join(",");
  }

  private static step(text: string): JsonValue {
    const [from = String.empty, to] = text.split(">");
    if (!Object.isUndefined(to))
      return { tool: "patch",
        changes: [{ path: from.replace("*", String.empty), kind: { type: "update", move_path: to }, diff: from.endsWith("*") ? "-a\n+b" : "" }] };
    const [kind, path] = [text.slice(0, text.indexOf(" ")), text.slice(text.indexOf(" ") + 1)];
    return { tool: "patch", changes: [{ path, kind: kind === "edit" ? "update" : kind, diff: kind === "add" ? "+a" : kind === "delete" ? "-a" : "-a\n+b" }] };
  }

  private static message(payloads: readonly JsonValue[]): Message {
    return new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed,
      payloads.map((payload, i) => new MessageDetail(i, DetailKind.FileChange, "change", payload, "t")), null, "t", null, "t");
  }
}
