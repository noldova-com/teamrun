/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonObject } from "@noldova/context.json";
import type { ISenderTokens } from "@noldova/teamrun.core";
import { PersonFlagTool, TeamRunChanges } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

@TestClass
export class PersonFlagToolTests {
  @TestMethod
  public async raisesAndRemovesAFlagWithTheCallersToken(): Promise<void> {
    const adding = RecordingMethod.answering({ id: "f1" });
    const removing = RecordingMethod.answering(null);
    const call = PersonFlagToolTests.callOf({ line: "Which name?" });

    const raised = await PersonFlagToolTests.toolOf(adding).handleAsync(call);
    const removed = await PersonFlagToolTests.removerOf(removing).handleAsync(PersonFlagToolTests.callOf({ flag_id: "f1" }));

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", line: "Which name?" }]), JSON.stringify(adding.payloads));
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", flagId: "f1" }]), JSON.stringify(removing.payloads));
    Assert.areEqual(JSON.stringify([JSON.stringify({ id: "f1" }), "teamrun:teamrun_flag_for_person"]),
      JSON.stringify([raised.content[0]?.value, raised.content[0]?.origin]));
    Assert.areEqual("teamrun:teamrun_remove_flag", removed.content[0]?.origin);
    Assert.isTrue(call.hasMarkedSending);
    Assert.areEqual("Low", TeamRunChanges.flag.risk?.default);
  }

  @TestMethod
  public async givesTheSuggestedAnswerToTheEngineAndRefusesABlankOne(): Promise<void> {
    const handler = RecordingMethod.answering({ id: "f1" });
    const tool = PersonFlagToolTests.toolOf(handler);

    await tool.handleAsync(PersonFlagToolTests.callOf({ line: "Release today?", suggested_answer: "Yes, release it." }));
    const thrown = await Assert.throwsAsync(() => tool.handleAsync(PersonFlagToolTests.callOf({ line: "Release today?", suggested_answer: " " })), ToolFailureException);

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", line: "Release today?", suggestedAnswer: "Yes, release it." }]), JSON.stringify(handler.payloads));
    Assert.isTrue(thrown.failure.message.includes("suggested_answer"), thrown.failure.message);
    Assert.areEqual(JSON.stringify(["line"]), JSON.stringify(TeamRunChanges.flag.inputSchema["required"]));
  }

  @TestMethod
  public async refusesABlankArgumentAnEndedTurnAndWhatTheEngineRefuses(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.Conflict, "You already have 5 open flags.")));
    const failures: string[] = [];
    for (const [tool, input] of new Map<PersonFlagTool, JsonObject>([[PersonFlagToolTests.toolOf(handler), { line: " " }],
      [PersonFlagToolTests.toolOf(handler, null), { line: "Look" }], [PersonFlagToolTests.toolOf(refusing), { line: "Look" }]])) {
      const thrown = await Assert.throwsAsync(() => tool.handleAsync(PersonFlagToolTests.callOf(input)), ToolFailureException);
      failures.push(`${thrown.failure.code} ${thrown.failure.message}`);
    }

    Assert.areEqual(0, handler.requests.length);
    Assert.isTrue(failures[0]?.startsWith("Refused ") === true, failures[0]);
    Assert.areEqual("Refused This call's turn has ended, so it can't flag anything or remove a flag.", failures[1]);
    Assert.areEqual("Refused You already have 5 open flags.", failures[2]);
  }

  private static toolOf(handler: RecordingMethod, token: string | null = "token-1"): PersonFlagTool {
    return new PersonFlagTool("teamrun", TeamRunChanges.flag, handler, PersonFlagToolTests.sendersOf(token), "line", "line",
      new Map([["suggested_answer", "suggestedAnswer"]]));
  }

  private static removerOf(handler: RecordingMethod): PersonFlagTool {
    return new PersonFlagTool("teamrun", TeamRunChanges.removeFlag, handler, PersonFlagToolTests.sendersOf("token-1"), "flag_id", "flagId");
  }

  private static sendersOf(token: string | null): ISenderTokens {
    return new SessionTokens(token);
  }

  private static callOf(input: JsonObject): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, input, 30_000, new AbortController().signal);
  }
}

class SessionTokens implements ISenderTokens {
  private readonly token: string | null;

  public constructor(token: string | null) {
    this.token = token;
  }

  public senderTokenOf(session: string): string | null {
    return session === "s1" ? this.token : null;
  }
}
