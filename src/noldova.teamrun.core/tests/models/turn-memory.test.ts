/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TurnMemory } from "@noldova/teamrun.core";

@TestClass
export class TurnMemoryTests {
  @TestMethod
  public keepsItsFoldersAndACopyOfTheProfileFolders(): void {
    const profiles = ["D:/profiles/work", "D:/profiles/home"];

    const memory = new TurnMemory("D:/data/memory/t1", false, profiles);
    profiles.push("D:/profiles/late");

    Assert.areEqual(JSON.stringify(["D:/data/memory/t1", false, ["D:/profiles/work", "D:/profiles/home"]]),
      JSON.stringify([memory.ownFolder, memory.followsTeammate, memory.profileFolders]));
  }

  @TestMethod
  public rejectsABlankOwnFolderOrProfileFolder(): void {
    Assert.areEqual("ownFolder", Assert.throws(() => new TurnMemory(" ", true, []), ArgumentException).parameterName);
    Assert.areEqual("profileFolders", Assert.throws(() => new TurnMemory("D:/data/memory/t1", true, ["D:/profiles/work", ""]), ArgumentException).parameterName);
  }
}
