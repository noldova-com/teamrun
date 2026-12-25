/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HeldPart } from "@noldova/teamrun.runtime";

@TestClass
export class HeldPartTests {
  @TestMethod
  public namesItsRequestAndItsStatementAndAddsItsTimes(): void {
    const read = new HeldPart("MessagePage", "SELECT json FROM messages WHERE chatId = ?");
    const event = new HeldPart(null, "MessageDetailAdded");

    read.add(20);
    read.add(5);

    Assert.areEqual("MessagePage SELECT messages", read.name);
    Assert.areEqual("MessageDetailAdded", event.name);
    Assert.areEqual(25, read.time);
    Assert.areEqual(0, event.time);
  }
}
