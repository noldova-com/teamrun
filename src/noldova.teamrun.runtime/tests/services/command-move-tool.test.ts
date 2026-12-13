/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, PermissionDecision, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import type { ISenderTokens } from "@noldova/teamrun.core";
import { CommandMoveTool, TeamRunChanges } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class CommandMoveToolTests {
  @TestMethod
  public async movesTheReportsCommandsWithTheCallersTokenWithoutAsking(): Promise<void> {
    const handler = RecordingMethod.answering({ moved: ["npm test"], ended: ["npm run lint"], failed: [] });
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);
    const call = CommandMoveToolTests.callOf({ teammate_id: "t2", chat_id: "c7" }, permissions);

    const result = await CommandMoveToolTests.toolOf(handler).handleAsync(call);

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", reportId: "t2", chatId: "c7" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(JSON.stringify({ moved: ["npm test"], ended: ["npm run lint"], failed: [] }), result.content[0]?.value);
    Assert.areEqual("teamrun:teamrun_move_command_to_background", result.content[0]?.origin);
    Assert.isTrue(call.hasMarkedSending);
    Assert.areEqual(JSON.stringify(["teammate_id", "chat_id"]), JSON.stringify(TeamRunChanges.moveCommand.inputSchema["required"]));
    Assert.areEqual("Low", TeamRunChanges.moveCommand.risk?.default);
  }

  @TestMethod
  public async movesNothingForABlankArgumentAnEndedTurnOrARefusalOfTheEngine(): Promise<void> {
    const handler = RecordingMethod.answering({ id: "m9" });
    const failures: string[] = [];
    const failOf = async (tool: CommandMoveTool, input: JsonObject): Promise<void> => {
      const thrown = await Assert.throwsAsync(() => tool.handleAsync(CommandMoveToolTests.callOf(input)), ToolFailureException);
      failures.push(`${thrown.failure.code} ${thrown.failure.message}`);
    };
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Conflict, "Nothing to move.")));

    await failOf(CommandMoveToolTests.toolOf(handler), { teammate_id: " ", chat_id: "c7" });
    await failOf(CommandMoveToolTests.toolOf(handler), { teammate_id: "t2" });
    await failOf(CommandMoveToolTests.toolOf(handler, null), { teammate_id: "t2", chat_id: "c7" });
    await failOf(CommandMoveToolTests.toolOf(refusing), { teammate_id: "t2", chat_id: "c7" });

    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(4, failures.length);
    Assert.isTrue(failures[2]?.endsWith("This call's turn has ended, so it can't move a command.") ?? false, failures[2]);
    Assert.isTrue(failures[3]?.includes("Nothing to move.") ?? false, failures[3]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): CommandMoveTool {
    const tokens: ISenderTokens = { senderTokenOf: session => session === "s1" ? token : null };
    return new CommandMoveTool("teamrun", handler, tokens);
  }

  private static callOf(input: JsonObject, permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.Denied)): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, input, 30_000, new AbortController().signal, permissions);
  }
}
