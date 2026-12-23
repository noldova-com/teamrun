/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { MessageReach, Resources, SteppedReply } from "@noldova/teamrun.core";

@TestClass
export class MessageReachTests {
  private static readonly reply: SteppedReply = new SteppedReply("m1", "c1");

  @TestMethod
  public noneMeetsNoReplyAndHasNoQuery(): void {
    Assert.isFalse(MessageReach.none.includes(MessageReachTests.reply));
    Assert.isNull(MessageReach.none.unjoined);
  }

  @TestMethod
  public allMeetsEveryReply(): void {
    Assert.isTrue(MessageReach.all.includes(MessageReachTests.reply));
    Assert.isTrue(MessageReach.all.includes(new SteppedReply("m2", "c2")));
    Assert.areEqual(Resources.selectUnjoinedReplies, MessageReach.all.unjoined?.text);
  }

  @TestMethod
  @TestData("c1", true)
  @TestData("c2", false)
  @TestData("m1", false)
  public oneChatMeetsOnlyItsOwnReplies(chatId: string, expected: boolean): void {
    const reach = MessageReach.ofChat(chatId);

    Assert.areEqual(expected, reach.includes(MessageReachTests.reply));
    Assert.areEqual(Resources.selectUnjoinedRepliesByChat, reach.unjoined?.text);
    Assert.areEqual(chatId, reach.unjoined?.parameters.join());
  }

  @TestMethod
  @TestData("m1", true)
  @TestData("m2", false)
  @TestData("c1", false)
  public oneMessageMeetsOnlyItself(messageId: string, expected: boolean): void {
    const reach = MessageReach.ofMessage(messageId);

    Assert.areEqual(expected, reach.includes(MessageReachTests.reply));
    Assert.areEqual(Resources.selectUnjoinedReplyById, reach.unjoined?.text);
    Assert.areEqual(messageId, reach.unjoined?.parameters.join());
  }

  @TestMethod
  @TestData("m1", true)
  @TestData("m2", true)
  @TestData("m3", false)
  public someMessagesMeetOnlyThemselves(messageId: string, expected: boolean): void {
    const reach = MessageReach.ofReadable(["m1", "m2"]);

    Assert.areEqual(expected, reach.includes(new SteppedReply(messageId, "c1")));
    Assert.areEqual(Resources.selectUnjoinedRepliesByIds, reach.unjoined?.text);
    Assert.areEqual("[\"m1\",\"m2\"]", reach.unjoined?.parameters.join());
    Assert.isTrue(reach.skipsUnreadable);
  }

  @TestMethod
  public aReachWithoutSomeMessagesMeetsTheOthers(): void {
    const reply = new SteppedReply("m2", "c1");

    Assert.isFalse(MessageReach.ofReadable(["m1", "m2"]).without(["m2"]).includes(reply));
    Assert.isTrue(MessageReach.ofReadable(["m1", "m2"]).without(["m1"]).includes(reply));
    Assert.isTrue(MessageReach.all.without(["m1"]).includes(reply));
    Assert.isFalse(MessageReach.all.skipsUnreadable);
  }
}
