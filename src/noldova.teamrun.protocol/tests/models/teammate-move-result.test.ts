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
import { TeammateFallback, TeammateMoveRefusal, TeammateMoveResult } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateMoveResultTests {
  @TestMethod
  public keepsWhereATeammateWorksAndWhyItStayedThroughJsonAndRefusesMalformedValues(): void {
    const moved = new TeammateMoveResult("t1", new TeammateFallback("a2", "model-b", "low"), null, null, "Ada goes on with Tuesday.");
    const stayed = new TeammateMoveResult("t1", null, TeammateMoveRefusal.UsedUp, "2026-12-29T06:00:00Z", "Ada wasn't moved: Tuesday is used up.");

    for (const value of [moved, stayed])
      Assert.areEqual(JSON.stringify(value.toJson()), JSON.stringify(TeammateMoveResult.fromJson(value.toJson()).toJson()));
    Assert.areEqual("a2", TeammateMoveResult.fromJson(moved.toJson()).worksOn?.providerId);
    Assert.areEqual(TeammateMoveRefusal.UsedUp, TeammateMoveResult.fromJson(stayed.toJson()).reason);
    Assert.areEqual("$.reason", Assert.throws(() => TeammateMoveResult.fromJson({ ...stayed.toJson(), reason: "Tired" }), JsonException).path);
    Assert.throws(() => new TeammateMoveResult(" ", null, null, null, "Ada"), ArgumentException);
    Assert.throws(() => new TeammateMoveResult("t1", null, null, null, " "), ArgumentException);
  }
}
