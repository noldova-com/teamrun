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
import { BackgroundTaskClearParams } from "@noldova/teamrun.protocol";

@TestClass
export class BackgroundTaskClearParamsTests {
  private static readonly json: object = { chatId: "conv-1", endedAt: "2026-11-02T20:00:00.000Z" };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = BackgroundTaskClearParams.fromJson(BackgroundTaskClearParamsTests.json);

    Assert.areEqual(JSON.stringify(BackgroundTaskClearParamsTests.json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new BackgroundTaskClearParams(String.empty, "2026-11-02T20:00:00.000Z"), ArgumentException);
    Assert.throws(() => new BackgroundTaskClearParams("conv-1", " "), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const chat = Assert.throws(() => BackgroundTaskClearParams.fromJson({ ...BackgroundTaskClearParamsTests.json, chatId: " " }), JsonException);
    const time = Assert.throws(() => BackgroundTaskClearParams.fromJson({ chatId: "conv-1" }), JsonException);

    Assert.areEqual("$.chatId", chat.path);
    Assert.areEqual("$.endedAt", time.path);
  }
}
