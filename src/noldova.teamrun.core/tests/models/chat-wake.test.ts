/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatWake, ChatWakeKind, ChatWakeState } from "@noldova/teamrun.core";

@TestClass
export class ChatWakeTests {
  @TestMethod
  public watchesATurnOnceThatContinuesTwoOfItsReplies(): void {
    const wake = ChatWakeTests.watching("r1", "r2").continuedBy("r1", "r3").continuedBy("r2", "r3");

    Assert.areEqual("r3", wake.watchedIds.join());
    Assert.areEqual("r1>r3,r2>r3", ChatWakeTests.linksOf(wake));
  }

  @TestMethod
  public staysAsItIsWhenAReplyAlreadyLedToTheTurn(): void {
    const wake = ChatWakeTests.watching("r1").continuedBy("r1", "r2").continuedBy("r1", "r3");

    const again = wake.continuedBy("r2", "r3");

    Assert.areEqual("r3", again.watchedIds.join());
    Assert.areEqual("r1>r2,r2>r3", ChatWakeTests.linksOf(again));
  }

  private static watching(...replyIds: string[]): ChatWake {
    return new ChatWake("w1", ChatWakeKind.Reply, "c1", "m1", "c2", replyIds, ChatWakeState.Waiting, null, 0, "2026-12-26T00:00:00.000Z");
  }

  private static linksOf(wake: ChatWake): string {
    return wake.continued.map(t => `${t.from}>${t.to}`).join();
  }
}
