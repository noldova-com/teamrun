/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatReturn } from "@noldova/teamrun.protocol";

@TestClass
export class ChatReturnTests {
  @TestMethod
  public namesTheMessageAndItsSenderThroughJson(): void {
    const json = { messageId: "m1", senderName: "Reviewer" };

    const read = ChatReturn.fromReader(JsonReader.fromValue(json));

    Assert.areEqual(JSON.stringify(json), JSON.stringify(read.toJson()));
    Assert.areEqual("m1,Reviewer", [read.messageId, read.senderName].join());
    Assert.throws(() => new ChatReturn(" ", "Reviewer"), ArgumentException);
    Assert.throws(() => new ChatReturn("m1", " "), ArgumentException);
  }
}
