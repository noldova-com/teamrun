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
import { ChatWrittenFoldersParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatWrittenFoldersParamsTests {
  private static readonly json: object = { chatId: "chat-1", messageId: "reply-2" };

  @TestMethod
  public roundTripsThroughJsonWithAndWithoutAReply(): void {
    const value = ChatWrittenFoldersParams.fromJson(ChatWrittenFoldersParamsTests.json);
    const whole = ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, messageId: null });

    Assert.areEqual(JSON.stringify(ChatWrittenFoldersParamsTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual("chat-1:reply-2", [value.chatId, value.messageId].join(":"));
    Assert.isNull(whole.messageId);
    Assert.areEqual(JSON.stringify({ chatId: "chat-1", messageId: null }), JSON.stringify(whole.toJson()));
  }

  @TestMethod
  public tellsWhetherTheWindowShowsTheChatAndNamesItOnlyThen(): void {
    const shown = ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, isShown: true });
    const other = ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, isShown: false });
    const unsaid = ChatWrittenFoldersParams.fromJson(ChatWrittenFoldersParamsTests.json);

    Assert.areEqual("true:false:false", [shown.isShown, other.isShown, unsaid.isShown].join(":"));
    Assert.areEqual(JSON.stringify({ ...ChatWrittenFoldersParamsTests.json, isShown: true }), JSON.stringify(shown.toJson()));
    Assert.areEqual(JSON.stringify(ChatWrittenFoldersParamsTests.json), JSON.stringify(other.toJson()));
  }

  @TestMethod
  public rejectsABlankChatOrReply(): void {
    Assert.throws(() => new ChatWrittenFoldersParams(" ", null), ArgumentException);
    Assert.throws(() => new ChatWrittenFoldersParams("chat-1", String.empty), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const chat = Assert.throws(() => ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, chatId: 1 }), JsonException);
    const reply = Assert.throws(() => ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, messageId: 2 }), JsonException);
    const shown = Assert.throws(() => ChatWrittenFoldersParams.fromJson({ ...ChatWrittenFoldersParamsTests.json, isShown: "yes" }), JsonException);

    Assert.areEqual("$.chatId:$.messageId:$.isShown", [chat.path, reply.path, shown.path].join(":"));
  }
}
