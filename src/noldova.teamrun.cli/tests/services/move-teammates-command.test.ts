/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UsageException } from "@noldova/desktop.cli";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TeammateFallback, TeammateMoveRefusal, TeammateMoveResult } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class MoveTeammatesCommandTests {
  @TestMethod
  public async movesTheNamedTeammatesAndPrintsForEachWhereItWorksOrWhyItStayed(): Promise<void> {
    const answers = [new TeammateMoveResult("t1", new TeammateFallback("a1"), null, null, "Ada goes on with Tuesday."),
      new TeammateMoveResult("t2", null, TeammateMoveRefusal.NotListed, null, "Bo wasn't moved: Tuesday isn't in its Sustain list.")].map(t => t.toJson());
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.teammateMoveTo", () => answers);

    const result = await context.runAsync("teamrun.moveTeammates", { providerId: "a1", teammateIds: ["t1", "t2"], model: "opus" });

    Assert.areEqual("Ada goes on with Tuesday.\nBo wasn't moved: Tuesday isn't in its Sustain list.", result.text);
    Assert.areEqual(JSON.stringify(answers), JSON.stringify(result.value));
    Assert.areEqual(JSON.stringify([{ teammateIds: ["t1", "t2"], chatId: null, providerId: "a1", model: "opus" }]),
      JSON.stringify(context.payloadsOf("teamrun.teammateMoveTo")));
  }

  @TestMethod
  public async movesEveryoneInAChatWhenNoTeammateIsNamedAndRefusesToMoveNobody(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.teammateMoveTo", () => []);

    await context.runAsync("teamrun.moveTeammates", { providerId: "a1", chat: "c1" });
    await Assert.throwsAsync(() => context.runAsync("teamrun.moveTeammates", { providerId: "a1" }), UsageException);

    Assert.areEqual(JSON.stringify([{ teammateIds: [], chatId: "c1", providerId: "a1", model: null }]),
      JSON.stringify(context.payloadsOf("teamrun.teammateMoveTo")));
  }
}
