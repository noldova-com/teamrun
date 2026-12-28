/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, TeammateMoveToParams } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateMoveToParamsTests {
  @TestMethod
  public namesEachTeammateOnceAndTakesWhatIsLeftOutAsEveryoneInTheChat(): void {
    const named = new TeammateMoveToParams(["t1", "t2", "t1"], null, "a1", "model-b");
    const everyone = TeammateMoveToParams.fromJson({ chatId: "c1", providerId: "a1" });
    const onDefault = new TeammateMoveToParams([], "c1", "a1", null);
    const inAll = TeammateMoveToParams.fromJson({ teammateIds: ["t1"], providerId: "a1" });

    Assert.areEqual(JSON.stringify({ teammateIds: ["t1", "t2"], chatId: null, providerId: "a1", model: "model-b" }), JSON.stringify(named.toJson()));
    Assert.areEqual(JSON.stringify(named.toJson()), JSON.stringify(TeammateMoveToParams.fromJson(named.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ teammateIds: [], chatId: "c1", providerId: "a1" }), JSON.stringify(everyone.toJson()));
    Assert.areEqual(JSON.stringify({ teammateIds: [], chatId: "c1", providerId: "a1", model: null }),
      JSON.stringify(TeammateMoveToParams.fromJson(onDefault.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ teammateIds: ["t1"], chatId: null, providerId: "a1" }), JSON.stringify(inAll.toJson()));
  }

  @TestMethod
  public refusesToMoveNobodyAndBlankValues(): void {
    Assert.isTrue(Assert.throws(() => new TeammateMoveToParams([], null, "a1"), ArgumentException).message.includes(Resources.teammateMoveUnnamed));
    Assert.throws(() => new TeammateMoveToParams([" "], null, "a1"), ArgumentException);
    Assert.throws(() => new TeammateMoveToParams([], " ", "a1"), ArgumentException);
    Assert.throws(() => new TeammateMoveToParams(["t1"], null, " "), ArgumentException);
    Assert.throws(() => new TeammateMoveToParams(["t1"], null, "a1", " "), ArgumentException);
  }
}
