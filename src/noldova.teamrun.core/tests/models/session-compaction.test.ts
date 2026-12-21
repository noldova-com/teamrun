/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SessionCompaction } from "@noldova/teamrun.core";

@TestClass
export class SessionCompactionTests {
  @TestMethod
  public holdsWhatToCompactAndRejectsBlanksAndBadBudgets(): void {
    const compaction = new SessionCompaction(null, "session-1", "D:/work", "Summary of earlier work.", 20_000);

    Assert.isNull(compaction.provider);
    Assert.areEqual("session-1", compaction.nativeSessionId);
    Assert.areEqual("D:/work", compaction.workingDirectory);
    Assert.areEqual("Summary of earlier work.", compaction.summary);
    Assert.areEqual(20_000, compaction.keptTokens);
    Assert.areEqual(0, new SessionCompaction(null, "session-1", "D:/work", "Summary.", 0).keptTokens);
    Assert.throws(() => new SessionCompaction(null, " ", "D:/work", "Summary.", 1), ArgumentException);
    Assert.throws(() => new SessionCompaction(null, "session-1", String.empty, "Summary.", 1), ArgumentException);
    Assert.throws(() => new SessionCompaction(null, "session-1", "D:/work", " ", 1), ArgumentException);
    Assert.throws(() => new SessionCompaction(null, "session-1", "D:/work", "Summary.", -1), ArgumentOutOfRangeException);
    Assert.throws(() => new SessionCompaction(null, "session-1", "D:/work", "Summary.", 1.5), ArgumentOutOfRangeException);
  }

  @TestMethod
  public leavesRoomForTheNextAnswerAndKeepsAQuarterOfTheWindow(): void {
    const windows = [4096, 64_000, 128_000, 200_000];

    Assert.areEqual(JSON.stringify([3072, 48_000, 108_800, 170_000]), JSON.stringify(windows.map(t => SessionCompaction.limitOf(t))));
    Assert.areEqual(JSON.stringify([1024, 16_000, 20_000, 20_000]), JSON.stringify(windows.map(t => SessionCompaction.keptOf(t))));
  }
}
