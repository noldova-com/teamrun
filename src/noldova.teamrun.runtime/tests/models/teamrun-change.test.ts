/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolRisk } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MethodName } from "@noldova/teamrun.protocol";
import { ChangeGuard, TeamRunChange } from "@noldova/teamrun.runtime";

@TestClass
export class TeamRunChangeTests {
  @TestMethod
  public keepsItsMethodAndAsksInItsOwnChatWithNoGuardByDefault(): void {
    const change = new TeamRunChange(TeamRunChangeTests.descriptor(), MethodName.TeammateDelete, new Map());

    Assert.areEqual(JSON.stringify([MethodName.TeammateDelete, false, true, ChangeGuard.None]),
      JSON.stringify([change.method, change.asks, change.asksInOwnChat, change.guard]));
  }

  @TestMethod
  public fillsThePayloadFromItsDefaultsTheCurrentValuesAndEachGivenArgumentByItsField(): void {
    const change = new TeamRunChange(TeamRunChangeTests.descriptor(), MethodName.TeammateUpdate,
      new Map([["teammate_id", "teammateId"], ["role", "role"], ["name", "name"]]), true, ChangeGuard.Caller, { role: null, model: null });

    const payload = change.payloadOf({ teammate_id: "t1", role: "Reviewer", ignored: "x" }, { model: "opus" });

    Assert.areEqual(JSON.stringify({ role: "Reviewer", model: "opus", teammateId: "t1" }), JSON.stringify(payload));
  }

  private static descriptor(): IToolDescriptor {
    return {
      name: "teamrun_change",
      description: "Changes something.",
      inputSchema: { type: "object" },
      hints: { isReadOnly: false },
      risk: { default: ToolRisk.Medium, maximum: ToolRisk.Medium },
      deadline: { default: 1000, maximum: 10_000 }
    };
  }
}
