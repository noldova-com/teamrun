/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DailyBackup, KeptBackup } from "@noldova/teamrun.protocol";

@TestClass
export class DailyBackupTests {
  private static readonly file: string = "/data/backups/teamrun-daily-20261222T172000Z.sqlite";
  private static readonly madeAt: string = "2026-12-22T17:20:00.000Z";

  @TestMethod
  public roundTripsThroughJson(): void {
    const made = { file: DailyBackupTests.file, madeAt: DailyBackupTests.madeAt, size: 4096, problem: null, kept: [], stoppedSince: null };
    const none = { file: null, madeAt: null, size: null, problem: "The backup couldn't be made.",
      kept: [new KeptBackup("a", DailyBackupTests.madeAt, 1, DailyBackupTests.file).toJson()], stoppedSince: DailyBackupTests.madeAt };

    const read = [made, none].map(t => DailyBackup.fromJson(t));

    Assert.areEqual(JSON.stringify([made, none]), JSON.stringify(read.map(t => t.toJson())));
    Assert.areEqual(JSON.stringify([[made.file, made.madeAt, made.size, null, 0, null], [null, null, null, none.problem, 1, DailyBackupTests.madeAt]]),
      JSON.stringify(read.map(t => [t.file, t.madeAt, t.size, t.problem, t.kept.length, t.stoppedSince])));
  }

  @TestMethod
  public rejectsBlanksANegativeSizeAndInvalidJson(): void {
    Assert.throws(() => new DailyBackup(" ", null, null, null), ArgumentException);
    Assert.throws(() => new DailyBackup(null, " ", null, null), ArgumentException);
    Assert.throws(() => new DailyBackup(null, null, -1, null), ArgumentOutOfRangeException);
    Assert.throws(() => new DailyBackup(null, null, null, " "), ArgumentException);
    Assert.throws(() => new DailyBackup(null, null, null, null, [], " "), ArgumentException);
    const json = new DailyBackup(DailyBackupTests.file, DailyBackupTests.madeAt, 1, "No room.").toJson();
    Assert.areEqual("$.file|$.madeAt|$.size|$.problem|$.kept|$.stoppedSince", [{ ...json, file: " " }, { ...json, madeAt: " " }, { ...json, size: "large" },
      { ...json, problem: " " }, { ...json, kept: null }, { ...json, stoppedSince: " " }]
      .map(t => Assert.throws(() => DailyBackup.fromJson(t), JsonException).path).join("|"));
  }
}
