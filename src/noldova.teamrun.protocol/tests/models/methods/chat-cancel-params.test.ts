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
    const values = [new ChatCancelParams("c1"), new ChatCancelParams("c1", true)];
    const read = values.map(t => ChatCancelParams.fromJson(t.toJson()));

    Assert.areEqual(`[{"chatId":"c1"},{"chatId":"c1","unsentOnly":true}]`, JSON.stringify(values.map(t => t.toJson())));
    Assert.areEqual("c1 false,c1 true", read.map(t => `${t.chatId} ${String(t.unsentOnly)}`).join());
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new ChatCancelParams(String.empty), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const paths = [{ chatId: String.empty }, { chatId: "c1", unsentOnly: "yes" }]
      .map(t => Assert.throws(() => ChatCancelParams.fromJson(t), JsonException).path);

    Assert.areEqual("$.chatId,$.unsentOnly", paths.join());
  }
}
