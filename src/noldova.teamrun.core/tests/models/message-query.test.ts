/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageQuery, MessageReach, Resources, SteppedReply } from "@noldova/teamrun.core";

@TestClass
export class MessageQueryTests {
  @TestMethod
  public keepsItsStatementItsValuesAndItsReach(): void {
    const query = new MessageQuery("SELECT ?", ["a", 1], MessageReach.none);

    Assert.areEqual("SELECT ?", query.query.text);
    Assert.areEqual("a,1", query.query.parameters.join());
    Assert.areEqual(MessageReach.none, query.reach);
  }

  @TestMethod
  public givesAPageTheChatAndTheSequenceTwiceThenTheLimitAndTheLength(): void {
    Assert.areEqual("c1,7,c1,7,20,99", MessageQuery.ofPage("SELECT ?", "c1", 7, 20, 99).query.parameters.join());
  }

  @TestMethod
  public givesAPageWithoutASequenceTheChatTwiceThenTheLimitAndTheUsualLength(): void {
    Assert.areEqual(`c1,c1,20,${Resources.messageReadLength}`, MessageQuery.ofPage("SELECT ?", "c1", null, 20).query.parameters.join());
  }

  @TestMethod
  public reachesThePagesOwnChat(): void {
    const query = MessageQuery.ofPage("SELECT ?", "c1", null, 20);

    Assert.areEqual("SELECT ?", query.query.text);
    Assert.isTrue(query.reach.includes(new SteppedReply("m1", "c1")));
    Assert.isFalse(query.reach.includes(new SteppedReply("m1", "c2")));
  }
}
