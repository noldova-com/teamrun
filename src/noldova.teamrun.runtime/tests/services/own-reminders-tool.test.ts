/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException, ToolCall, ToolFailureException } from "@noldova/desktop.runtime";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OwnRemindersTool, TeamRunChanges, TeamRunTools } from "@noldova/teamrun.runtime";

import { RecordingMethod } from "../fixtures/recording-method.fixture.js";

@TestClass
export class OwnRemindersToolTests {
  @TestMethod
  public async listsAndCancelsWithTheCallersToken(): Promise<void> {
    const listing = RecordingMethod.answering({ chatId: "c1", reminders: [] });
    const cancelling = RecordingMethod.answering(null);
    const calls = [{}, { reminder_id: "r1" }].map(t => OwnRemindersToolTests.callOf(t));
    const [list, cancel] = calls;
    Assert.isDefined(list);
    Assert.isDefined(cancel);

    const listed = await OwnRemindersToolTests.listerOf(listing).handleAsync(list);
    const cancelled = await OwnRemindersToolTests.cancellerOf(cancelling).handleAsync(cancel);

    Assert.areEqual(JSON.stringify([{ senderToken: "token-1" }]), JSON.stringify(listing.payloads));
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", reminderId: "r1" }]), JSON.stringify(cancelling.payloads));
    Assert.areEqual(JSON.stringify([JSON.stringify({ chatId: "c1", reminders: [] }), "teamrun:teamrun_list_reminders"]),
      JSON.stringify([listed.content[0]?.value, listed.content[0]?.origin]));
    Assert.areEqual("teamrun:teamrun_cancel_reminder", cancelled.content[0]?.origin);
    Assert.areEqual("false,true", calls.map(t => t.hasMarkedSending).join(","));
    Assert.areEqual("true Low,false Low", [TeamRunTools.listReminders, TeamRunChanges.cancelReminder]
      .map(t => `${t.hints?.isReadOnly} ${t.risk?.maximum}`).join(","));
  }

  @TestMethod
  public async refusesABlankIdAnEndedTurnAndAReminderThatNoLongerWaits(): Promise<void> {
    const handler = RecordingMethod.answering(null);
    const refusing = RecordingMethod.refusing(new MethodFailureException(new Failure(FailureCode.NotFound, "You have no such reminder.")));
    const failures: string[] = [];
    for (const [tool, id] of new Map([[OwnRemindersToolTests.cancellerOf(handler), " "], [OwnRemindersToolTests.cancellerOf(handler, null), "r1"],
      [OwnRemindersToolTests.cancellerOf(refusing), "r1"]])) {
      const thrown = await Assert.throwsAsync(() => tool.handleAsync(OwnRemindersToolTests.callOf({ reminder_id: id })), ToolFailureException);
      failures.push(`${thrown.failure.code} ${thrown.failure.message}`);
    }

    Assert.areEqual(0, handler.requests.length);
    Assert.isTrue(failures[0]?.includes("reminder_id") === true, failures[0]);
    Assert.areEqual("Refused This call's turn has ended, so it has no reminders to list or cancel.", failures[1]);
    Assert.areEqual("Refused You have no such reminder.", failures[2]);
  }

  private static listerOf(handler: RecordingMethod): OwnRemindersTool {
    return new OwnRemindersTool("teamrun", TeamRunTools.listReminders, handler, { senderTokenOf: () => "token-1" }, false);
  }

  private static cancellerOf(handler: RecordingMethod, token: string | null = "token-1"): OwnRemindersTool {
    return new OwnRemindersTool("teamrun", TeamRunChanges.cancelReminder, handler, { senderTokenOf: () => token }, true);
  }

  private static callOf(input: JsonObject): ToolCall {
    return new ToolCall("s1", "c2/t1", {}, input, 30_000, new AbortController().signal);
  }
}
