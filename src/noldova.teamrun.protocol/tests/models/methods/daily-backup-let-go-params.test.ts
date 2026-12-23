/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DailyBackupLetGoParams } from "@noldova/teamrun.protocol";

@TestClass
export class DailyBackupLetGoParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndRejectsWhatIsNoId(): void {
    const read = DailyBackupLetGoParams.fromJson({ backupIds: ["a", "b"] });

    Assert.areEqual("a,b", read.backupIds.join());
    Assert.areEqual(JSON.stringify({ backupIds: ["a", "b"] }), JSON.stringify(read.toJson()));
    Assert.throws(() => new DailyBackupLetGoParams([" "]), ArgumentException);
    Assert.throws(() => DailyBackupLetGoParams.fromJson({ backupIds: [1] }), JsonException);
  }
}
