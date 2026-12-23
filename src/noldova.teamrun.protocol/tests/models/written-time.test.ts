/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, WrittenTime } from "@noldova/teamrun.protocol";

@TestClass
export class WrittenTimeTests {
  private static readonly at: string = "2026-11-12T15:00:00.000Z";

  @TestMethod
  public readsTheTimesOfAPayloadThatCanBeUsedAndNoneFromAnythingElse(): void {
    const first = { start: 0, text: "at 15:00", at: WrittenTimeTests.at };
    const second = { start: 20, text: "on Nov 14 at 09:00", at: "2026-11-14T09:00:00.000Z" };
    const damaged = [null, "text", 7, [], {}, { ...first, start: -1 }, { ...first, start: 1.5 }, { ...first, start: "0" }, { ...first, text: " " }, { ...first, text: 1 },
      { ...first, at: "soon" }, { ...first, at: 1 }];

    Assert.areEqual(JSON.stringify([first, second]), JSON.stringify(WrittenTime.ofPayload({ times: [first, ...damaged, second] }).map(t => t.toJson())));
    for (const payload of [null, "text", 7, [first], {}, { times: null }, { times: first }])
      Assert.areEqual(0, WrittenTime.ofPayload(payload).length);
  }

  @TestMethod
  public rewritesEachTimeAtItsOwnPlaceAndLeavesTheSameWordsElsewhereAndATimeThatIsNotThere(): void {
    const text = "Meet at 15:00: A resets at 15:00, B at 15:00.";
    const places = [24, 36].map(t => new WrittenTime(t, "at 15:00", WrittenTimeTests.at));
    const write = (time: WrittenTime): string => `at <${time.start}> o'clock`;

    Assert.areEqual("Meet at 15:00: A resets at <24> o'clock, B at <36> o'clock.", WrittenTime.rewrite(text, places, write));
    Assert.areEqual("Meet at 15:00: A resets at <24> o'clock, B at…", WrittenTime.rewrite("Meet at 15:00: A resets at 15:00, B at…", places, write));
    Assert.areEqual(text, WrittenTime.rewrite(text, [], write));
    Assert.areEqual(text, WrittenTime.rewrite(text, [new WrittenTime(4, "at 15:00", WrittenTimeTests.at)], write));
  }

  @TestMethod
  public tellsTheLocalDayAndMovesWithItsText(): void {
    const time = new WrittenTime(3, "at 15:00", new Date(2026, 10, 12, 15, 0).toISOString());
    const moved = time.movedBy(10);

    Assert.isTrue(time.isOn(new Date(2026, 10, 12, 0, 0).toISOString()));
    Assert.isFalse(time.isOn(new Date(2026, 10, 11, 23, 59).toISOString()));
    Assert.isFalse(time.isOn(new Date(2025, 10, 12, 15, 0).toISOString()));
    Assert.areEqual(JSON.stringify([13, time.text, time.at]), JSON.stringify([moved.start, moved.text, moved.at]));
    Assert.areEqual("at 3:00 PM,on Nov 12, 3:00 PM", [Resources.formatWrittenTime("3:00 PM", true), Resources.formatWrittenTime("Nov 12, 3:00 PM", false)].join(","));
  }

  @TestMethod
  public rejectsAPlaceThatIsNoneBlankWordsAndATimeThatCannotBeRead(): void {
    for (const start of [-1, 0.5, Number.NaN])
      Assert.throws(() => new WrittenTime(start, "at 15:00", WrittenTimeTests.at), ArgumentOutOfRangeException);
    Assert.throws(() => new WrittenTime(0, " ", WrittenTimeTests.at), ArgumentException);
    Assert.throws(() => new WrittenTime(0, "at 15:00", "soon"), ArgumentException);
  }
}
