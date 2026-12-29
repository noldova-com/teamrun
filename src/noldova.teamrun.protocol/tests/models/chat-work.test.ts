/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatWork } from "@noldova/teamrun.protocol";

@TestClass
export class ChatWorkTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const work = new ChatWork(["Builder"], ["Reviewer"], 2, "2026-12-29T00:00:00.000Z");

    const json = { repliers: ["Builder"], askers: ["Reviewer"], taskCount: 2, reminderAt: "2026-12-29T00:00:00.000Z" };
    Assert.areEqual(JSON.stringify(json), JSON.stringify(ChatWork.fromJson(work.toJson()).toJson()));
    Assert.throws(() => ChatWork.fromJson({}), JsonException);
    Assert.throws(() => new ChatWork([], [], -1, null), ArgumentOutOfRangeException);
  }

  @TestMethod
  public isEmptyOnlyWhenNothingGoesOn(): void {
    const works = [
      new ChatWork([], [], 0, null), new ChatWork(["Builder"], [], 0, null), new ChatWork([], ["Builder"], 0, null), new ChatWork([], [], 1, null),
      new ChatWork([], [], 0, "2026-12-29T00:00:00.000Z")
    ];

    Assert.areEqual("true,false,false,false,false", works.map(t => t.isEmpty).join(","));
  }
}
