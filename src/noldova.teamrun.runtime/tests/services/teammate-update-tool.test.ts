/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolHandler, PermissionDecision, ToolCall, ToolContent, ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { ILoweredModes, LoweredMode } from "@noldova/teamrun.core";
import { TeammateUpdateTool } from "@noldova/teamrun.runtime";

import { ChangeServices } from "../fixtures/change-services.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class TeammateUpdateToolTests {
  @TestMethod
  public async comparesNoModesForATeammateThatIsNotThereOrNotNamed(): Promise<void> {
    const modes = new CountingModes();
    const tool = new TeammateUpdateTool(new DoneUpdater(), new ChangeServices().teammatesService, modes);

    const answers = [await TeammateUpdateToolTests.callAsync(tool, "t9"), await TeammateUpdateToolTests.callAsync(tool, null),
      await TeammateUpdateToolTests.callAsync(tool, "t1")];

    Assert.areEqual("Done.|Done.|Done.", answers.join("|"));
    Assert.areEqual(1, modes.compared);
  }

  private static async callAsync(tool: TeammateUpdateTool, teammateId: string | null): Promise<string> {
    const result = await tool.handleAsync(new ToolCall("s1", "c1/t1", {}, Object.isNull(teammateId) ? {} : { teammate_id: teammateId }, 30_000,
      new AbortController().signal, new ScriptedPermissions(() => PermissionDecision.AllowedOnce)));
    return result.content.map(t => t.value).join();
  }
}

class DoneUpdater implements IToolHandler {
  public handleAsync(_call: ToolCall): Promise<ToolResult> {
    return Promise.resolve(new ToolResult([ToolContent.fromText("Done.", "teamrun_update_teammate")]));
  }
}

class CountingModes implements ILoweredModes {
  public compared: number = 0;

  public loweredModeOfAsync(): Promise<LoweredMode | null> {
    this.compared++;
    return Promise.resolve(null);
  }
}
