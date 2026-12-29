/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatArchiveParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatArchiveParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndAsksFirstUnlessToldOtherwise(): void {
    Assert.areEqual(JSON.stringify({ chatId: "chat-1", anyway: false }), JSON.stringify(ChatArchiveParams.fromJson({ chatId: "chat-1" }).toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "chat-1", anyway: true }),
      JSON.stringify(ChatArchiveParams.fromJson(new ChatArchiveParams("chat-1", true).toJson()).toJson()));
    Assert.throws(() => ChatArchiveParams.fromJson({ chatId: "chat-1", anyway: "yes" }), JsonException);
    Assert.throws(() => new ChatArchiveParams(" "), ArgumentException);
  }
}
