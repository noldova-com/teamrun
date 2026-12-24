/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { KeptBackup } from "@noldova/teamrun.protocol";

@TestClass
export class KeptBackupTests {
  private static readonly madeAt: string = "2026-12-20T17:20:00.000Z";

  @TestMethod
  public roundTripsThroughJson(): void {
    const backups = [new KeptBackup("content loss", KeptBackupTests.madeAt, 4096, "/data/a.sqlite"), new KeptBackup(null, KeptBackupTests.madeAt, 0, "/data/b.sqlite")];

    const read = backups.map(t => KeptBackup.fromReader(JsonReader.fromValue(t.toJson())));

    Assert.areEqual(JSON.stringify([["content loss", KeptBackupTests.madeAt, 4096, "/data/a.sqlite"], [null, KeptBackupTests.madeAt, 0, "/data/b.sqlite"]]),
      JSON.stringify(read.map(t => [t.id, t.madeAt, t.size, t.file])));
    Assert.areEqual(JSON.stringify(backups), JSON.stringify(read));
  }

  @TestMethod
  public rejectsBlanksANegativeSizeAndInvalidJson(): void {
    Assert.throws(() => new KeptBackup(" ", KeptBackupTests.madeAt, 1, "/data/a.sqlite"), ArgumentException);
    Assert.throws(() => new KeptBackup(null, " ", 1, "/data/a.sqlite"), ArgumentException);
    Assert.throws(() => new KeptBackup(null, KeptBackupTests.madeAt, -1, "/data/a.sqlite"), ArgumentOutOfRangeException);
    Assert.throws(() => new KeptBackup(null, KeptBackupTests.madeAt, 1, " "), ArgumentException);
    const json = new KeptBackup("a", KeptBackupTests.madeAt, 1, "/data/a.sqlite").toJson();
    Assert.areEqual("$.id|$.madeAt|$.size|$.file", [{ ...json, id: " " }, { ...json, madeAt: " " }, { ...json, size: "large" }, { ...json, file: " " }]
      .map(t => Assert.throws(() => KeptBackup.fromReader(JsonReader.fromValue(t)), JsonException).path).join("|"));
  }
}
