/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, MessageDetail, WrittenTime } from "@noldova/teamrun.protocol";
import { WrittenTimes } from "@noldova/teamrun.runtime";

import { ChangingSettings } from "../fixtures/changing-settings.fixture.js";
import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class WrittenTimesTests {
  private static readonly text: string = "A resets at 18:05, B on Nov 14 at 09:00.";

  @TestMethod
  public writesEachTimeInThePersonsFormatWithTheDateOnAnotherDayAndFollowsAChange(): void {
    const settings = new DeclaredSettings();
    const times = new WrittenTimes(settings);
    const detail = WrittenTimesTests.detail([new WrittenTime(9, "at 18:05", new Date(2026, 10, 12, 18, 5).toISOString()).toJson(),
      new WrittenTime(21, "on Nov 14 at 09:00", new Date(2026, 10, 14, 9, 0).toISOString()).toJson()]);

    Assert.areEqual("A resets at 6:05 PM, B on Nov 14, 2026, 9:00 AM.", times.textOf(detail));
    settings.write("desktop.timeFormat", "HH:mm");
    settings.write("desktop.dateTimeFormat", "d MMM yyyy, HH:mm");
    Assert.areEqual("A resets at 18:05, B on 14 Nov 2026, 09:00.", times.textOf(detail));
  }

  @TestMethod
  public keepsTheWordsOfADetailStoredWithoutTimes(): void {
    Assert.areEqual(WrittenTimesTests.text, new WrittenTimes(new DeclaredSettings()).textOf(WrittenTimesTests.detail(null)));
  }

  @TestMethod
  public writesInTheDefaultFormatsWhenASettingHoldsNone(): void {
    const detail = WrittenTimesTests.detail([new WrittenTime(9, "at 18:05", new Date(2026, 10, 12, 18, 5).toISOString()).toJson()]);

    for (const value of [null, " ", 12])
      Assert.areEqual("A resets at 6:05 PM, B on Nov 14 at 09:00.", new WrittenTimes(new ChangingSettings(value)).textOf(detail));
  }

  private static detail(times: JsonValue): MessageDetail {
    return new MessageDetail(1, DetailKind.Error, WrittenTimesTests.text, { times }, new Date(2026, 10, 12, 8, 0).toISOString());
  }
}
