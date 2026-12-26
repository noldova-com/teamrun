/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { OwedWakes } from "@noldova/teamrun.core";
import { Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

@TestClass
export class OwedWakesTests {
  @TestMethod
  public holdsAMarkUntilItsChatIsTaken(): void {
    const settled: string[] = [];
    const wakes = new OwedWakes(t => settled.push(t));

    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t2");

    Assert.areEqual("true,0", [wakes.owes("r1"), settled.length].join());
    Assert.areEqual("true,false", [wakes.owesChat("c1"), wakes.owesChat("c2")].join());
  }

  @TestMethod
  public takesOnlyTheMarkOfTheTaskATurnAnswersSoAReplysOtherPromisedTurnStillHoldsIt(): void {
    const settled: string[] = [];
    const wakes = new OwedWakes(t => settled.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t2");

    wakes.take("c1", "t1");
    const first = wakes.owes("r1");
    wakes.take("c1", "t2");

    Assert.areEqual("true,false", [first, wakes.owes("r1")].join());
    Assert.areEqual("c1,c1", settled.join());
  }

  @TestMethod
  public takesNoMarkForATurnNamingATaskNoMarkNamesSoTheReplyKeepsWaitingForItsOwnTurn(): void {
    const settled: string[] = [];
    const wakes = new OwedWakes(t => settled.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");

    wakes.take("c1", "t9");

    Assert.areEqual("true,0", [wakes.owes("r1"), settled.length].join());
  }

  @TestMethod
  public namesTheRepliesWhoseMarksATurnAnswersByItsTaskOrAllOfTheChatsForNoTask(): void {
    const wakes = new OwedWakes(() => undefined);
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");
    wakes.owe(OwedWakesTests.reply("r2", "c1"), "t2");
    wakes.owe(OwedWakesTests.reply("r2", "c1"), "t3");
    wakes.owe(OwedWakesTests.reply("r3", "c2"), "t1");

    Assert.areEqual(JSON.stringify([["r2"], ["r1", "r2"], [], []]),
      JSON.stringify([wakes.ownersOf("c1", "t2"), wakes.ownersOf("c1", null), wakes.ownersOf("c1", "t9"), wakes.ownersOf("c3", "t1")]));
  }

  @TestMethod
  @TestData(null, "t1")
  @TestData("t1", null)
  public takesEveryMarkOfAChatForATurnNamingNoTaskAndAMarkWithNoTaskForAnyTurnSettlingTheChatOnce(taken: string | null, owed: string | null): void {
    const settled: string[] = [];
    const wakes = new OwedWakes(t => settled.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), owed);
    wakes.owe(OwedWakesTests.reply("r2", "c1"), "t2");
    wakes.owe(OwedWakesTests.reply("r3", "c2"), "t1");

    wakes.take("c1", taken);
    wakes.take("c3", null);

    Assert.areEqual(Object.isNull(owed) ? "false,true,true" : "false,false,true", [wakes.owes("r1"), wakes.owes("r2"), wakes.owes("r3")].join());
    Assert.areEqual("c1", settled.join());
  }

  @TestMethod
  @TestData("t9", "true,true,true", "")
  @TestData("t2", "true,false,true", "c1")
  @TestData(null, "false,false,true", "c1")
  public dropsOnlyTheMarkOfTheTaskWhoseTurnWontStartOrEveryMarkOfTheChatForNoTaskAndLeavesTheOthersHoldingTheirReplies(dropped: string | null,
    owes: string, settled: string): void {
    const settles: string[] = [];
    const wakes = new OwedWakes(t => settles.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");
    wakes.owe(OwedWakesTests.reply("r2", "c1"), "t2");
    wakes.owe(OwedWakesTests.reply("r3", "c2"), "t9");

    wakes.drop("c1", dropped);

    Assert.areEqual(owes, [wakes.owes("r1"), wakes.owes("r2"), wakes.owes("r3")].join());
    Assert.areEqual(settled, settles.join());
  }

  @TestMethod
  @TestData("t1", "true,")
  @TestData(null, "false,c1")
  public keepsAMarkWithNoTaskWhenANamedTasksTurnWontStartAndDropsItWhenEveryTurnTheSessionOwedWont(dropped: string | null, expected: string): void {
    const settles: string[] = [];
    const wakes = new OwedWakes(t => settles.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), null);

    wakes.drop("c1", dropped);

    Assert.areEqual(expected, [wakes.owes("r1"), settles.join()].join());
  }

  @TestMethod
  public clearsEveryMarkWithoutSettling(): void {
    const settled: string[] = [];
    const wakes = new OwedWakes(t => settled.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"), "t1");

    wakes.clear();

    Assert.areEqual("false,0", [wakes.owes("r1"), settled.length].join());
  }

  private static reply(id: string, chatId: string): Message {
    return new Message(id, chatId, 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t", [], null, null);
  }
}
