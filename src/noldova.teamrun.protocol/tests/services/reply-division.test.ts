/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, ReplyDivision, RequestedSettings }
  from "@noldova/teamrun.protocol";

@TestClass
export class ReplyDivisionTests {
  @TestMethod
  public readsWhichReplyAMessageWasSentIntoAndWhen(): void {
    const steer = ReplyDivisionTests.message("s1", 2, { steeredInto: "r1" }, 3);
    const others: readonly JsonValue[] = [null, ["steeredInto"], "steeredInto", { steeredInto: 1 }, {}];

    Assert.areEqual("r1", ReplyDivision.steeredIntoOf(steer));
    Assert.areEqual(ReplyDivisionTests.timeAt(3), ReplyDivision.steeredAtOf(steer));
    Assert.areEqual(others.map(() => "null").join(), others.map(t => String(ReplyDivision.steeredIntoOf(ReplyDivisionTests.message("s1", 2, t, 3)))).join());
    Assert.areEqual(ReplyDivisionTests.timeAt(0), ReplyDivision.steeredAtOf(ReplyDivisionTests.message("s1", 2, null, 3)));
  }

  @TestMethod
  public leavesAReplyNothingWasSentIntoWhole(): void {
    const reply = ReplyDivisionTests.reply([1, 2]);

    Assert.areEqual("0,1>", ReplyDivisionTests.describe(reply, [ReplyDivisionTests.message("s1", 2, { steeredInto: "r2" }, 1), ReplyDivisionTests.message("m1", 0, null, 0)]));
  }

  @TestMethod
  public dividesAReplyAtTheFirstOwnStepThatBeganAfterEachMessage(): void {
    const reply = ReplyDivisionTests.reply([1, 3, 5, 9]);
    const steers = [ReplyDivisionTests.message("s2", 7, { steeredInto: "r1" }, 6), ReplyDivisionTests.message("s1", 4, { steeredInto: "r1" }, 3)];

    Assert.areEqual("0,1>s1 2>s2 3>", ReplyDivisionTests.describe(reply, steers));
  }

  @TestMethod
  public keepsTheOrderOfMessagesNoStepStandsBetweenAndOfOnesAfterTheLastStep(): void {
    const reply = ReplyDivisionTests.reply([1, 5]);
    const steers = [2, 3, 8].map((t, index) => ReplyDivisionTests.message(`s${index}`, index + 2, { steeredInto: "r1" }, t));

    Assert.areEqual("0>s0 >s1 1>s2 >", ReplyDivisionTests.describe(reply, steers));
  }

  @TestMethod
  public passesOverASubAgentsStep(): void {
    const own = ReplyDivisionTests.reply([1, 4, 6]);
    const reply = own.withDetails(own.details.map(t => t.sequence === 1 ? new MessageDetail(1, DetailKind.Command, t.text, null, t.createdAt, 0) : t));

    Assert.areEqual("0,1>s1 2>", ReplyDivisionTests.describe(reply, [ReplyDivisionTests.message("s1", 2, { steeredInto: "r1" }, 3)]));
  }

  private static describe(reply: Message, messages: readonly Message[]): string {
    return ReplyDivision.partsOf(reply, messages).map(t => `${t.details.map(u => u.sequence).join()}>${t.steer?.id ?? String.empty}`).join(" ");
  }

  private static timeAt(minute: number): string {
    return new Date(Date.UTC(2026, 11, 22, 20, minute)).toISOString();
  }

  private static message(id: string, sequence: number, payload: JsonValue, minute: number): Message {
    const start = ReplyDivisionTests.timeAt(0);
    return new Message(id, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Look.", payload, ReplyDivisionTests.timeAt(minute))], null, start, null, start);
  }

  private static reply(minutes: readonly number[]): Message {
    const start = ReplyDivisionTests.timeAt(0);
    return new Message("r1", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      minutes.map((t, index) => new MessageDetail(index, DetailKind.Text, `Text ${index}`, null, ReplyDivisionTests.timeAt(t))),
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), start, start,
      ReplyDivisionTests.timeAt(59));
  }
}
