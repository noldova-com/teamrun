/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AntigravityUsageReader } from "@noldova/teamrun.providers";

import { AntigravityLimitsRecording } from "../../fixtures/antigravity-limits.recording.js";

@TestClass
export class AntigravityUsageReaderTests {
  @TestMethod
  public readsTheFiveHourAndWeeklyLimitsOfEachGroupWithTheFiveHourOneFirst(): void {
    Assert.areEqual([
      "gemini FiveHour 100 2026-12-19T22:03:27Z", "gemini Weekly 25 2026-12-25T19:04:27Z", "3p FiveHour 0 null", "3p Weekly 0 null"
    ].join(","), AntigravityUsageReaderTests.read(JSON.stringify(AntigravityLimitsRecording.usage)));
  }

  @TestMethod
  public leavesOutAGroupOrWindowItDoesntKnowAndKeepsTheRemainderWithinItsRange(): void {
    const buckets: readonly JsonObject[] = [
      { id: "gemini-weekly", window: "weekly", remaining_fraction: -0.5, reset_time: null }, { id: "gemini-5h", window: "5h", remaining_fraction: 1.5 },
      { id: "gemini-day", window: "day", remaining_fraction: 0 }, { id: "other-5h", window: "5h", remaining_fraction: 0 }];

    Assert.areEqual("gemini FiveHour 0 null,gemini Weekly 100 null", AntigravityUsageReaderTests.read(AntigravityUsageReaderTests.output(buckets)));
    Assert.areEqual("null", AntigravityUsageReaderTests.read(AntigravityUsageReaderTests.output(buckets.slice(2))));
  }

  @TestMethod
  public readsNothingFromAnOutputItCantRead(): void {
    for (const output of ["", "Not signed in", "{}", JSON.stringify({ command: { data: { groups: 5 } } }), AntigravityUsageReaderTests.output([{ id: "gemini-5h", window: "5h" }])])
      Assert.areEqual("null", AntigravityUsageReaderTests.read(output), output);
  }

  private static output(buckets: readonly JsonObject[]): string {
    return JSON.stringify({ command: { data: { groups: [{ buckets }] } } });
  }

  private static read(output: string): string {
    return AntigravityUsageReader.read(output)?.map(t => `${t.pool} ${t.name} ${t.usedPercent} ${t.resetsAt}`).join(",") ?? "null";
  }
}
