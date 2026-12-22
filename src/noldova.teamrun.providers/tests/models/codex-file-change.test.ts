/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CodexFileChange } from "@noldova/teamrun.providers";

@TestClass
export class CodexFileChangeTests {
  @TestMethod
  public readsEachFormCodexGivesAKindInAndNamesAMovedFileByBothPaths(): void {
    const read = (change: JsonValue): CodexFileChange => CodexFileChange.fromReader(JsonReader.fromValue(change));
    const moved = read({ path: "/w/a.ts", kind: { type: "update", move_path: "/w/b.ts" }, diff: "-a" });

    Assert.areEqual("/w/a.ts,/w/b.ts,move", [moved.path, moved.movePath, moved.kind].join(","));
    Assert.areEqual(JSON.stringify([{ path: "/w/a.ts to /w/b.ts", kind: "move", diff: "-a" }, { path: "c", kind: "add", diff: null },
      { path: "d", kind: "delete", diff: null }, { path: "e", kind: "update", diff: null }, { path: "f", kind: "update", diff: null }]),
      JSON.stringify([moved, read({ path: "c", kind: "add" }), read({ path: "d", kind: { type: "delete", move_path: "x" }, diff: null }), read({ path: "e" }),
        read({ path: "f", kind: ["add"] })].map(t => t.toJson())));
  }
}
