/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatStoppedReply, Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class ChatStoppedReplyTests {
  @TestMethod
  public readsTheReplyAndWhetherOnlyItsHelpersWereStoppedFromItsOwnJson(): void {
    const reply = ChatStoppedReplyTests.reply();

    const read = [true, false].map(t => ChatStoppedReply.fromJson(new ChatStoppedReply(reply, t).toJson()));

    Assert.areEqual("true,false", read.map(t => t.helpersOnly).join());
    Assert.areEqual(JSON.stringify([reply.toJson(), reply.toJson()]), JSON.stringify(read.map(t => t.reply.toJson())));
    Assert.areEqual(reply.id, Message.fromJson(new ChatStoppedReply(reply, true).toJson()).id);
  }

  @TestMethod
  public refusesAReplyThatDoesntSayWhatWasStopped(): void {
    const refusal = Assert.throws(() => ChatStoppedReply.fromJson(ChatStoppedReplyTests.reply().toJson()), JsonException);

    Assert.areEqual("$.helpersOnly", refusal.path);
  }

  private static reply(): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Cancelled, [], provenance, "t", "t", "t");
  }
}
