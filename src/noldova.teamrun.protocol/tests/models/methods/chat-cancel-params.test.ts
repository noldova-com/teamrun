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
import { ChatCancelParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatCancelParamsTests {
  @TestMethod
  public roundTripsThroughJsonWithTheFieldOnlyWhenOnlyUnsentMessagesAreTakenBack(): void {
    const values = [new ChatCancelParams("c1"), new ChatCancelParams("c1", true), new ChatCancelParams("c1", true, "s1")];
    const read = values.map(t => ChatCancelParams.fromJson(t.toJson()));

    Assert.areEqual(`[{"chatId":"c1"},{"chatId":"c1","unsentOnly":true},{"chatId":"c1","unsentOnly":true,"sendId":"s1"}]`,
      JSON.stringify(values.map(t => t.toJson())));
    Assert.areEqual("c1 false null,c1 true null,c1 true s1", read.map(t => `${t.chatId} ${String(t.unsentOnly)} ${String(t.sendId)}`).join());
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new ChatCancelParams(String.empty), ArgumentException);
    Assert.throws(() => new ChatCancelParams("c1", true, " "), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const paths = [{ chatId: String.empty }, { chatId: "c1", unsentOnly: "yes" }, { chatId: "c1", sendId: " " }]
      .map(t => Assert.throws(() => ChatCancelParams.fromJson(t), JsonException).path);

    Assert.areEqual("$.chatId,$.unsentOnly,$.sendId", paths.join());
  }
}
