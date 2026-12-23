/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchRulesRunParams } from "@noldova/teamrun.protocol";

@TestClass
export class ScratchRulesRunParamsTests {
  private static readonly json: object = { chats: [{ chatId: "c1", size: 5, usedAt: "2026-03-05T10:00:00" }, { chatId: "c2", size: null, usedAt: "2026-03-06T10:00:00" }] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(ScratchRulesRunParamsTests.json), JSON.stringify(ScratchRulesRunParams.fromJson(ScratchRulesRunParamsTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.chats", ScratchRulesRunParamsTests.pathOf({ chats: "c1" }));
    Assert.areEqual("$.chats.0", ScratchRulesRunParamsTests.pathOf({ chats: ["c1"] }));
    Assert.areEqual("$.chats.0.usedAt", ScratchRulesRunParamsTests.pathOf({ chats: [{ chatId: "c1", size: 5, usedAt: " " }] }));
  }

  private static pathOf(value: object): string {
    return Assert.throws(() => ScratchRulesRunParams.fromJson(value), JsonException).path;
  }
}
