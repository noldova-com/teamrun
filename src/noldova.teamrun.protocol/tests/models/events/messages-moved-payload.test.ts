/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Message, MessageAuthor, MessagesMovedPayload, MessageStatus } from "@noldova/teamrun.protocol";

@TestClass
export class MessagesMovedPayloadTests {
  @TestMethod
  public roundTripsThroughJsonWithTheMessagesInTheirPlaces(): void {
    const messages = [MessagesMovedPayloadTests.message(4), MessagesMovedPayloadTests.message(5)];
    const value = new MessagesMovedPayload("c1", messages);
    messages.pop();
    const read = MessagesMovedPayload.fromJson(value.toJson());

    Assert.areEqual(JSON.stringify(value.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual("c1,4,m4,m5", [read.chatId, read.fromSequence, ...read.messages.map(t => t.id)].join());
  }

  @TestMethod
  public rejectsABlankChatNoMessagesAndPlacesWithAGapOrOutOfOrder(): void {
    const [fourth, fifth, sixth] = [4, 5, 6].map(t => MessagesMovedPayloadTests.message(t));
    Assert.isDefined(fourth);
    Assert.isDefined(fifth);
    Assert.isDefined(sixth);

    Assert.throws(() => new MessagesMovedPayload(" ", [fourth]), ArgumentException);
    for (const messages of [[], [fourth, sixth], [fifth, fourth]])
      Assert.throws(() => new MessagesMovedPayload("c1", messages), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.messages", Assert.throws(() => MessagesMovedPayload.fromJson({ chatId: "c1", messages: "m4" }), JsonException).path);
  }

  private static message(sequence: number): Message {
    return new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
  }
}
