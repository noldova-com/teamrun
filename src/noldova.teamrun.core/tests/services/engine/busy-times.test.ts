/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { BusyTimes } from "@noldova/teamrun.core";

@TestClass
export class BusyTimesTests {
  private static readonly minute: number = 60_000;

  @TestMethod
  @TestData("no turn", "", 100, 65)
  @TestData("a turn that still runs", "60+a", 100, 25)
  @TestData("a turn that ended", "20+a 60-a", 70, -5)
  @TestData("a turn longer ago", "20+a 60-a", 95, 60)
  @TestData("two turns", "20+a 60-a 70+a 90-a", 100, 5)
  @TestData("two turns at once", "20+a 30+b 60-a 70-b", 80, -5)
  @TestData("a turn noted twice", "20+a 30+a 60-a", 70, -5)
  @TestData("the end of a turn that never began", "20+a 40-b 60-a 65-a", 70, -5)
  @TestData("many turns, the first long ago", "0+a 10-a 60+a 70-a 80+a 90-a 100+a 110-a", 120, 55)
  public countsOnlyTheTimeWithoutATurn(name: string, notes: string, now: number, since: number): void {
    let time = 0;
    const times = new BusyTimes({ now: () => time * BusyTimesTests.minute, delayAsync: () => Promise.resolve() });
    const turns = new Map([["a", {}], ["b", {}]]);
    for (const [, at, sign, turn] of notes.matchAll(/(\d+)([+-])(\w)/gu)) {
      time = Number(at);
      const noted = turns.get(String(turn)) ?? {};
      if (sign === "+")
        times.begin("chat", "ada", noted);
      else
        times.end("chat", "ada", noted);
    }

    const earliest = (teammateId: string | null): number => times.idleSince("chat", teammateId, now * BusyTimesTests.minute) / BusyTimesTests.minute;
    Assert.areEqual(since, earliest("ada"), name);
    Assert.areEqual(now - 35, earliest(null), name);
  }
}
