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
import type { ISenderTokens } from "@noldova/teamrun.core";
import { LeftMessage, WaitingMessagesTaken } from "@noldova/teamrun.protocol";
import { Resources, TakeWaitingMessagesTool, TeamRunTools } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";
import { ScriptedPermissions } from "../fixtures/scripted-permissions.fixture.js";

@TestClass
export class TakeWaitingMessagesToolTests {
  @TestMethod
  public async takesTheMessagesInWithTheCallersTokenWithoutAskingAndSaysWhichStay(): Promise<void> {
    const handler = RecordingMethod.answering(new WaitingMessagesTaken(1, 1, [new LeftMessage("C1", "It needs permission.")]).toJson());
    const permissions = new ScriptedPermissions(() => PermissionDecision.Denied);

    const result = await TakeWaitingMessagesToolTests.toolOf(handler).handleAsync(TakeWaitingMessagesToolTests.callWith(permissions));

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1" }]), JSON.stringify(handler.payloads));
    Assert.areEqual(0, permissions.requests.length);
    Assert.areEqual(`2 waiting messages come into this reply, 1 from the person and 1 from teammates. ${Resources.takeWaitingOrder}\n`
      + "1 message stays until this reply ends:\n- From C1: It needs permission.|teamrun:teamrun_take_waiting_messages",
      `${result.content[0]?.value}|${result.content[0]?.origin}`);
    Assert.areEqual(JSON.stringify([[], { isReadOnly: true, isDestructive: false, isOpenWorld: false }]),
      JSON.stringify([TeamRunTools.takeWaitingMessages.inputSchema["required"], TeamRunTools.takeWaitingMessages.hints]));
    Assert.isTrue(Resources.takeWaitingDescription.includes("In a long reply, take in what waits"));
  }

  @TestMethod
  public saysHowManyComeInAndHowManyStay(): void {
    const stays = new LeftMessage(null, "It names two teammates.");

    Assert.areEqual(Resources.takeWaitingNone, Resources.formatWaitingTaken(new WaitingMessagesTaken(0, 0, [])));
    Assert.areEqual(`1 waiting message comes into this reply, 1 from the person and 0 from teammates. ${Resources.takeWaitingOrder}`,
      Resources.formatWaitingTaken(new WaitingMessagesTaken(1, 0, [])));
    Assert.areEqual("2 messages stay until this reply ends:\n- From the person: It names two teammates.\n- From the person: It names two teammates.",
      Resources.formatWaitingTaken(new WaitingMessagesTaken(0, 0, [stays, stays])));
  }

  @TestMethod
  public async takesNothingForAnEndedTurnOrARefusalOfTheEngine(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Conflict, "It takes none.")));
    const failures: string[] = [];
    for (const tool of [TakeWaitingMessagesToolTests.toolOf(handler, null), TakeWaitingMessagesToolTests.toolOf(refusing)])
      failures.push((await Assert.throwsAsync(() => tool.handleAsync(TakeWaitingMessagesToolTests.callWith()), ToolFailureException)).failure.message);

    Assert.areEqual(0, handler.requests.length);
    Assert.areEqual(Resources.takeWaitingNoRunningTurn, failures[0]);
    Assert.isTrue(failures[1]?.includes("It takes none.") ?? false, failures[1]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): TakeWaitingMessagesTool {
    const tokens: ISenderTokens = { senderTokenOf: session => session === "s1" ? token : null };
    return new TakeWaitingMessagesTool("teamrun", handler, tokens);
  }

  private static callWith(permissions: ScriptedPermissions = new ScriptedPermissions(() => PermissionDecision.Denied)): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, {}, 30_000, new AbortController().signal, permissions);
  }
}
