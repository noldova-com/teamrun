/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderUpdateRecord, Resources } from "@noldova/teamrun.core";

@TestClass
export class ProviderUpdateRecordTests {
  @TestMethod
  public isDueOnceTheSameVersionHasBeenTheNewestForADay(): void {
    const seen = new ProviderUpdateRecord("claude").seen("2.1.342", 1_000);
    const same = seen.seen("2.1.342", 50_000);
    const due = 1_000 + Resources.providerUpdateWait;

    Assert.areEqual(24 * 60 * 60 * 1_000, Resources.providerUpdateWait);
    Assert.isTrue(seen === same);
    Assert.areEqual(due, same.dueAt());
    Assert.areEqual("false,true", [same.isDue(due - 1), same.isDue(due)].join(","));
  }

  @TestMethod
  public startsTheDayAgainForANewerVersionAndForAClockSetBackAndForgetsAWithdrawnOne(): void {
    const seen = new ProviderUpdateRecord("claude", null, 0, null, null, null, "2.1.340", 5).seen("2.1.342", 1_000).offered().failed().cancelled();

    const newer = seen.seen("2.1.343", 2_000);
    const back = seen.seen("2.1.342", 500);
    const withdrawn = seen.seen(null, 2_000);

    Assert.areEqual("2.1.342,2.1.342,2.1.342", [seen.offeredVersion, seen.failedVersion, seen.cancelledVersion].join(","));
    Assert.areEqual(JSON.stringify(new ProviderUpdateRecord("claude", "2.1.343", 2_000, null, null, null, "2.1.340", 5).toJson()), JSON.stringify(newer.toJson()));
    Assert.areEqual(500, back.seenAt);
    Assert.areEqual(null, withdrawn.version);
    Assert.areEqual(null, withdrawn.dueAt());
    Assert.isFalse(withdrawn.isDue(Number.MAX_SAFE_INTEGER));
    Assert.isTrue(withdrawn === withdrawn.seen(null, 3_000));
  }

  @TestMethod
  public keepsItsLastUpdateAndReadsBackWhatItWrites(): void {
    const updated = new ProviderUpdateRecord("claude").seen("2.1.342", 1_000).offered().updated("2.1.342", 9_000);

    const read = ProviderUpdateRecord.fromReader(JsonReader.parse(JSON.stringify(updated.toJson())));

    Assert.areEqual(JSON.stringify({ kind: "claude", version: null, seenAt: 0, offeredVersion: null, failedVersion: null, cancelledVersion: null, updatedVersion: "2.1.342", updatedAt: 9_000 }),
      JSON.stringify(read.toJson()));
  }
}
