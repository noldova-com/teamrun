/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SendResultText } from "@noldova/teamrun.providers";

@TestClass
export class SendResultTextTests {
  @TestMethod
  public keepsALongSendsResultWholeWithoutItsMessagesText(): void {
    const result = { sent: { id: "m1", details: [{ text: "x".repeat(100) }] }, replies: [{ teammateName: "Bob", details: [] }] };
    const kept = JSON.stringify({ sent: { id: "m1", details: [] }, replies: [{ teammateName: "Bob", details: [] }] });

    Assert.areEqual(kept, SendResultText.cut("teamrun_send_message", JSON.stringify(result), 20));
    Assert.areEqual(kept, SendResultText.cut("teamrun_message_report", JSON.stringify(result), 20));
    Assert.areEqual(JSON.stringify(result), SendResultText.cut("teamrun_send_message", JSON.stringify(result), 1000));
  }

  @TestMethod
  public cutsAnyOtherResult(): void {
    const text = JSON.stringify({ details: "x".repeat(100) });

    Assert.areEqual(text.slice(0, 20), SendResultText.cut("teamrun_list_chats", text, 20));
    Assert.areEqual(text.slice(0, 20), SendResultText.cut(null, text, 20));
    Assert.areEqual("Failed: no", SendResultText.cut("teamrun_send_message", "Failed: no such chat.", 10));
  }
}
