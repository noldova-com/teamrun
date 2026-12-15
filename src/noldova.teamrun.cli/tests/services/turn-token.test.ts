/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { UsageException } from "@noldova/desktop.cli";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class TurnTokenTests {
  @TestMethod
  public async refusesToFlagOrToRemoveAFlagOutsideATeammatesTurn(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    const flagged = await Assert.throwsAsync(() => context.runAsync("teamrun.flagForPerson", { line: ["Look"] }), UsageException);
    const removed = await Assert.throwsAsync(() => context.runAsync("teamrun.removeFlag", { flagId: "f1" }), UsageException);

    Assert.areEqual("Only a teammate's running turn flags something for the person or removes a flag.", flagged.message);
    Assert.areEqual(flagged.message, removed.message);
    Assert.areEqual(0, context.requests.length);
  }
}
