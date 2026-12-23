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
import { ChatMemberSettings, ChatReplySettings, RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class ChatReplySettingsTests {
  @TestMethod
  public preservesItsFieldsAndRejectsABlankOne(): void {
    const requested = new RequestedSettings("claude", "opus", "high", null, "plan");
    const own = new ChatReplySettings("c1", "t1", "a1", requested, ["model"], true, new ChatMemberSettings("sonnet", null));
    const plain = new ChatReplySettings("c2", null, null, requested, []);

    for (const settings of [own, plain])
      Assert.areEqual(JSON.stringify(settings.toJson()), JSON.stringify(ChatReplySettings.fromJson(settings.toJson()).toJson()));
    Assert.areEqual("true,false", [own.isChosen("model"), own.isChosen("effort")].join(","));
    Assert.areEqual("$.input.chatId", Assert.throws(() => ChatReplySettings.fromJson({ ...own.toJson(), chatId: " " }, "$.input"), JsonException).path);
    Assert.throws(() => new ChatReplySettings(" ", null, null, requested, []), ArgumentException);
    Assert.throws(() => new ChatReplySettings("c1", " ", null, requested, []), ArgumentException);
    Assert.throws(() => new ChatReplySettings("c1", null, " ", requested, []), ArgumentException);
  }
}
