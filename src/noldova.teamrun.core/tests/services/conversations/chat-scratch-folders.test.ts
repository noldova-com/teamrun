/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatFolders, ChatScratchFolders } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ChatScratchFoldersTests {
  @TestMethod
  public makesEachChatsScratchFolderBesideTheChatsFoldersAndKeepsWhatItHolds(): void {
    using directory = new TemporaryDataDirectory();
    const scratch = new ChatScratchFolders(directory.path);

    Assert.areEqual(0, scratch.list().length);
    const path = scratch.prepare("c1");
    writeFileSync(join(path, "probe.txt"), "kept");
    scratch.prepare("c1");

    Assert.areEqual(join(directory.path, "scratch", "c1"), path);
    Assert.areEqual(path, scratch.pathOf("c1"));
    Assert.areEqual("c1", scratch.list().join(","));
    Assert.areEqual("kept", readFileSync(join(path, "probe.txt"), "utf8"));
    Assert.isFalse(path.startsWith(new ChatFolders(directory.path).pathOf("c1")));
    Assert.isFalse(existsSync(join(path, ".git")));
  }

  @TestMethod
  public listsOnlyFoldersAndRemovesAChatsScratchFolderWithWhatItHoldsLeavingTheOthers(): void {
    using directory = new TemporaryDataDirectory();
    const scratch = new ChatScratchFolders(directory.path);
    mkdirSync(join(scratch.prepare("c1"), "deep", "er"), { recursive: true });
    writeFileSync(join(scratch.pathOf("c1"), "deep", "er", "out.log"), "log");
    scratch.prepare("c2");
    writeFileSync(join(directory.path, "scratch", "stray.txt"), "file");

    scratch.remove("c1");
    scratch.remove("gone");

    Assert.areEqual("c2", scratch.list().join(","));
    Assert.isFalse(existsSync(scratch.pathOf("c1")));
  }
}
