/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandMoveResult } from "@noldova/teamrun.protocol";

@TestClass
export class CommandMoveResultTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { moved: ["npm test"], ended: ["npm run lint"], failed: ["npm run build: tasks are off"], skipped: ["npm run dev"],
      unrecorded: ["npm test"], interrupted: true };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(CommandMoveResult.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify({ moved: [], ended: [], failed: [], skipped: [], unrecorded: [], interrupted: false }),
      JSON.stringify(new CommandMoveResult([], [], [], [], [], false).toJson()));
  }

  @TestMethod
  public rejectsABlankCommandInEveryList(): void {
    Assert.throws(() => new CommandMoveResult([" "], [], [], [], [], false), ArgumentException);
    Assert.throws(() => new CommandMoveResult([], [""], [], [], [], false), ArgumentException);
    Assert.throws(() => new CommandMoveResult([], [], [" "], [], [], false), ArgumentException);
    Assert.throws(() => new CommandMoveResult([], [], [], [""], [], false), ArgumentException);
    Assert.throws(() => new CommandMoveResult([], [], [], [], [" "], false), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const json = { moved: [], ended: ["a", 7], failed: [], skipped: [], unrecorded: [], interrupted: false };
    const exception = Assert.throws(() => CommandMoveResult.fromJson(json), JsonException);

    Assert.areEqual("$.ended.1", exception.path);
  }
}
