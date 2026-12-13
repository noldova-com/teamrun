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
import { ChatSessionResetParams, MethodName, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class ChatSessionResetParamsTests {
  @TestMethod
  public roundTripsATeammateAndTheDefaultTeammateWithAndWithoutATokenThroughJson(): void {
    const teammate = new ChatSessionResetParams("c1", "grok", "token-1");
    const fallback = ChatSessionResetParams.fromJson({ chatId: "c1", teammateId: null });

    Assert.areEqual(JSON.stringify({ chatId: "c1", teammateId: "grok", senderToken: "token-1" }), JSON.stringify(teammate.toJson()));
    Assert.areEqual(JSON.stringify(teammate.toJson()), JSON.stringify(ChatSessionResetParams.fromJson(teammate.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "c1", teammateId: null }), JSON.stringify(fallback.toJson()));
    Assert.areEqual("null null", `${String(fallback.teammateId)} ${String(fallback.senderToken)}`);
    Assert.areEqual("ChatSessionReset sessionReset", `${MethodName.ChatSessionReset} ${Resources.sessionResetSource}`);
  }

  @TestMethod
  public roundTripsTheSessionAResetIsMeantFor(): void {
    const scoped = new ChatSessionResetParams("c1", "grok", null, "s1");

    Assert.areEqual(JSON.stringify({ chatId: "c1", teammateId: "grok", nativeSessionId: "s1" }), JSON.stringify(scoped.toJson()));
    Assert.areEqual("s1", ChatSessionResetParams.fromJson(scoped.toJson()).nativeSessionId);
    Assert.isNull(ChatSessionResetParams.fromJson({ chatId: "c1", teammateId: null }).nativeSessionId);
  }

  @TestMethod
  public refusesABlankChatTeammateOrTokenAndReportsAMalformedFieldAtItsPath(): void {
    Assert.throws(() => new ChatSessionResetParams(" ", null), ArgumentException);
    Assert.throws(() => new ChatSessionResetParams("c1", " "), ArgumentException);
    Assert.throws(() => new ChatSessionResetParams("c1", null, " "), ArgumentException);
    Assert.throws(() => new ChatSessionResetParams("c1", null, null, " "), ArgumentException);
    Assert.areEqual("$.chatId", Assert.throws(() => ChatSessionResetParams.fromJson({ chatId: 7, teammateId: null }), JsonException).path);
    Assert.areEqual("$.teammateId", Assert.throws(() => ChatSessionResetParams.fromJson({ chatId: "c1", teammateId: " " }), JsonException).path);
    Assert.areEqual("$.teammateId", Assert.throws(() => ChatSessionResetParams.fromJson({ chatId: "c1" }), JsonException).path);
    Assert.areEqual("$.senderToken", Assert.throws(() => ChatSessionResetParams.fromJson({ chatId: "c1", teammateId: null, senderToken: "" }), JsonException).path);
    Assert.areEqual("$.nativeSessionId",
      Assert.throws(() => ChatSessionResetParams.fromJson({ chatId: "c1", teammateId: null, nativeSessionId: 3 }), JsonException).path);
  }
}
