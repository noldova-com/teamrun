/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatDeleteParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatDeleteParamsTests {
  @TestMethod
  public roundTripsThroughJsonWithTheCountOnlyWhenTheCallerCounted(): void {
    const counted = { chatId: "conv-1", expectedFiles: 3 };

    Assert.areEqual(JSON.stringify(counted), JSON.stringify(ChatDeleteParams.fromJson(counted).toJson()));
    Assert.areEqual(3, ChatDeleteParams.fromJson(counted).expectedFiles);
    Assert.areEqual(JSON.stringify({ chatId: "conv-1" }), JSON.stringify(ChatDeleteParams.fromJson({ chatId: "conv-1", expectedFiles: null }).toJson()));
    Assert.isNull(ChatDeleteParams.fromJson({ chatId: "conv-1" }).expectedFiles);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new ChatDeleteParams(String.empty), ArgumentException);
    Assert.throws(() => new ChatDeleteParams("conv-1", -1), ArgumentOutOfRangeException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const blank = Assert.throws(() => ChatDeleteParams.fromJson({ chatId: String.empty }), JsonException);
    const fraction = Assert.throws(() => ChatDeleteParams.fromJson({ chatId: "conv-1", expectedFiles: 0.5 }), JsonException);

    Assert.areEqual("$.chatId", blank.path);
    Assert.areEqual("$.expectedFiles", fraction.path);
  }
}
