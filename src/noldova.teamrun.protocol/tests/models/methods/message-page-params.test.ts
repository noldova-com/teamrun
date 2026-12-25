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
import { MessagePageParams, Resources } from "@noldova/teamrun.protocol";

@TestClass
export class MessagePageParamsTests {
  private static readonly json: object = { chatId: "conv-1", beforeSequence: 40, afterSequence: null, limit: 50 };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = MessagePageParams.fromJson(MessagePageParamsTests.json);

    Assert.areEqual(JSON.stringify(MessagePageParamsTests.json), JSON.stringify(value.toJson()));
    Assert.areEqual(40, value.beforeSequence);
    Assert.isNull(value.afterSequence);
    Assert.areEqual(50, value.limit);
    Assert.areEqual(7, MessagePageParams.fromJson({ ...MessagePageParamsTests.json, beforeSequence: null, afterSequence: 7 }).afterSequence);
  }

  @TestMethod
  public asksForShortenedStepsOnlyWhenSetAndSaysSoOnlyThen(): void {
    const asked = new MessagePageParams("conv-1", 40, null, 50, true);

    Assert.areEqual(JSON.stringify({ ...MessagePageParamsTests.json, shortensSteps: true }), JSON.stringify(asked.toJson()));
    Assert.isTrue(MessagePageParams.fromJson(asked.toJson()).shortensSteps);
    Assert.isFalse(MessagePageParams.fromJson(MessagePageParamsTests.json).shortensSteps);
    Assert.isFalse(MessagePageParams.fromJson({ ...MessagePageParamsTests.json, shortensSteps: false }).shortensSteps);
    const exception = Assert.throws(() => MessagePageParams.fromJson({ ...MessagePageParamsTests.json, shortensSteps: "yes" }), JsonException);

    Assert.areEqual("$.shortensSteps", exception.path);
  }

  @TestMethod
  public asksForAPageThatFillsAViewOnlyWhenSetAndLetsItHoldMoreMessages(): void {
    const { maximumFoldedPageSize } = Resources;
    const asked = new MessagePageParams("conv-1", 40, null, maximumFoldedPageSize, false, true);

    Assert.areEqual(JSON.stringify({ ...MessagePageParamsTests.json, limit: maximumFoldedPageSize, foldsReplies: true }), JSON.stringify(asked.toJson()));
    Assert.isTrue(MessagePageParams.fromJson(asked.toJson()).foldsReplies);
    Assert.isFalse(MessagePageParams.fromJson(MessagePageParamsTests.json).foldsReplies);
    Assert.isFalse(MessagePageParams.fromJson({ ...MessagePageParamsTests.json, foldsReplies: false }).foldsReplies);
    Assert.throws(() => new MessagePageParams("conv-1", 40, null, maximumFoldedPageSize + 1, false, true), ArgumentOutOfRangeException);
    const exception = Assert.throws(() => MessagePageParams.fromJson({ ...MessagePageParamsTests.json, foldsReplies: "yes" }), JsonException);

    Assert.areEqual("$.foldsReplies", exception.path);
  }

  @TestMethod
  public liesAroundOneMessageOnlyWhenItFillsAView(): void {
    const around = new MessagePageParams("conv-1", 41, 40, 50, false, true);

    Assert.isTrue(MessagePageParams.fromJson(around.toJson()).isAround);
    Assert.isFalse(new MessagePageParams("conv-1", 41, null, 50, false, true).isAround);
    Assert.isFalse(new MessagePageParams("conv-1", null, 40, 50, false, true).isAround);
    Assert.throws(() => new MessagePageParams("conv-1", 42, 40, 50, false, true), ArgumentException);
    Assert.throws(() => new MessagePageParams("conv-1", 41, 40, 50), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new MessagePageParams(String.empty, null, null, 50), ArgumentException);
    Assert.throws(() => new MessagePageParams("conv-1", -1, null, 50), ArgumentOutOfRangeException);
    Assert.throws(() => new MessagePageParams("conv-1", null, 1.5, 50), ArgumentOutOfRangeException);
    Assert.throws(() => new MessagePageParams("conv-1", 3, 3, 50), ArgumentException);
    Assert.throws(() => new MessagePageParams("conv-1", null, null, 0), ArgumentOutOfRangeException);
    Assert.throws(() => new MessagePageParams("conv-1", null, null, 501), ArgumentOutOfRangeException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const exception = Assert.throws(() => MessagePageParams.fromJson({ ...MessagePageParamsTests.json, limit: "many" }), JsonException);

    Assert.areEqual("$.limit", exception.path);
  }
}
