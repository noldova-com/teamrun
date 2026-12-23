/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TimedText } from "@noldova/teamrun.core";
import { WrittenTime } from "@noldova/teamrun.protocol";

@TestClass
export class TimedTextTests {
  private static readonly at: string = "2026-11-12T15:00:00.000Z";

  @TestMethod
  public keepsATimesPlaceInALongerTextThatHoldsTheSameWordsBeforeAndAfterIt(): void {
    const resets = TimedText.endingWith("It resets at 15:00.", "at 15:00", TimedTextTests.at);
    const said = resets.within("Stopped: Shift at 15:00 is out. It resets at 15:00.").followedBy("Stopped: Shift at 15:00 is out. It resets at 15:00. The provider said: back at 15:00");

    Assert.areEqual("Stopped: Shift at 15:00 is out. It resets <2026-11-12T15:00:00.000Z>. The provider said: back at 15:00",
      WrittenTime.rewrite(said.text, said.times, t => `<${t.at}>`));
    Assert.areEqual(1, said.times.length);
  }

  @TestMethod
  public holdsNoTimeWhenNoneIsGivenOrItCannotBeRead(): void {
    Assert.areEqual(0, new TimedText("Offline").times.length);
    Assert.areEqual(0, TimedText.endingWith("It resets at NaN:NaN.", "at NaN:NaN", "soon").times.length);
  }
}
