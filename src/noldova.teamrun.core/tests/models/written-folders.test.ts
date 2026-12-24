/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { WrittenFolders } from "@noldova/teamrun.core";
import { DetailKind } from "@noldova/teamrun.protocol";

import { ToldReplies } from "../fixtures/told-replies.fixture.js";

@TestClass
export class WrittenFoldersTests {
  @TestMethod
  @TestData("a.ts")
  @TestData("api/a.ts")
  @TestData("api/v1/")
  @TestData("./api//a.ts")
  @TestData("../a.ts")
  @TestData("../../../../../a.ts")
  @TestData("api/../a.ts")
  @TestData("api/..")
  @TestData("..")
  @TestData(".")
  @TestData("/")
  @TestData("/a.ts")
  @TestData("/far/away/a.ts")
  @TestData("C:\\far\\a.ts")
  @TestData("C:\\a.ts")
  @TestData("\\\\host\\share\\a.ts")
  @TestData("api\\a.ts")
  public savesAFolderThatResolvesLikeTheFilesOwnPath(file: string): void {
    const base = path.resolve("/work/chat");
    const written = new WrittenFolders();

    written.addStored(WrittenFolders.formatOf([ToldReplies.step(0, DetailKind.FileChange, { changes: [{ path: file, kind: "update", diff: null }] })]), base);

    Assert.areEqual(path.dirname(path.resolve(base, file)), written.all.join("|"));
  }

  @TestMethod
  public keepsEachFolderOnceWhereItWasLastWritten(): void {
    const written = new WrittenFolders();

    for (const json of ["{\"folders\":[\"a\",\"b\"]}", null, "{\"folders\":[\"c\",\"./a\"]}", "{\"folders\":[]}"])
      written.addStored(json, path.resolve("/work"));

    Assert.areEqual(["b", "c", "a"].map(t => path.resolve("/work", t)).join("|"), written.all.join("|"));
  }
}
