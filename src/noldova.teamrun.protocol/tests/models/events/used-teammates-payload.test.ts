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
import { UsedTeammatesPayload } from "@noldova/teamrun.protocol";

@TestClass
export class UsedTeammatesPayloadTests {
  @TestMethod
  public roundTripsTheIdsInTheirOrderThroughJson(): void {
    for (const json of [{ teammateIds: ["t2", "t1"] }, { teammateIds: [] }])
      Assert.areEqual(JSON.stringify(json), JSON.stringify(UsedTeammatesPayload.fromJson(json).toJson()));
  }

  @TestMethod
  public refusesABlankIdAndAPayloadWithoutTheList(): void {
    Assert.throws(() => new UsedTeammatesPayload(["t1", " "]), ArgumentException);
    Assert.areEqual("$.teammateIds", Assert.throws(() => UsedTeammatesPayload.fromJson({}), JsonException).path);
  }
}
