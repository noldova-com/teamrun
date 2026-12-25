/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReportedWindow } from "@noldova/teamrun.core";

@TestClass
export class ReportedWindowTests {
  @TestMethod
  public theWindowOfTheReplyThatEndedLaterIsTheNewestAndTheFirstWinsWhenNeitherDid(): void {
    const earlier = new ReportedWindow(1, "2026-01-01T00:00:00.000Z");
    const later = new ReportedWindow(2, "2026-01-02T00:00:00.000Z");
    const together = new ReportedWindow(3, later.endedAt);
    const running = new ReportedWindow(4, null);

    Assert.areEqual("2,2,3,2,1,4,4", [earlier.newestWith(later), later.newestWith(earlier), together.newestWith(later), running.newestWith(later),
      earlier.newestWith(running), running.newestWith(null), running.newestWith(new ReportedWindow(5, null))].map(t => t.tokens).join());
  }
}
