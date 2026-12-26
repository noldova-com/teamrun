/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WaitingSender } from "@noldova/teamrun.core";
import { Message, MessageAuthor, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

@TestClass
export class WaitingSenderTests {
  @TestMethod
  public namesTheTeammateThatSentAMessageAndNobodyForThePersonsAlsoFromTheCommandLine(): void {
    const teammates = WaitingSenderTests.read(new MessageSender("other", "t1", "Bob"));
    const persons = WaitingSenderTests.read(null);
    const commandLines = WaitingSenderTests.read(MessageSender.fromCommandLine("c"));

    Assert.areEqual("Bob", teammates.name);
    Assert.isNull(persons.name);
    Assert.isNull(commandLines.name);
    Assert.areEqual("m,60000", [teammates.id, teammates.since].join());
  }

  private static read(sender: MessageSender | null): WaitingSender {
    const at = "1970-01-01T00:01:00.000Z";
    return WaitingSender.of(new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, at, null, at, [], null, null, [], sender));
  }
}
