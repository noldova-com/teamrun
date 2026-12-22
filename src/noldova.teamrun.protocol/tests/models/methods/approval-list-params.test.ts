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
import { ApprovalListParams } from "@noldova/teamrun.protocol";

@TestClass
export class ApprovalListParamsTests {
  @TestMethod
  public readsAChatAloneOrWithTheIdToReadOnAfter(): void {
    const after = { chatId: "c1", afterId: "a1", messageId: null };

    Assert.areEqual(JSON.stringify(after), JSON.stringify(ApprovalListParams.fromJson(after).toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "c1", afterId: null, messageId: null }), JSON.stringify(ApprovalListParams.fromJson({ chatId: "c1" }).toJson()));
    Assert.isNull(new ApprovalListParams("c1").afterId);
    Assert.isNull(ApprovalListParams.fromJson({ chatId: "c1", afterId: null }).afterId);
  }

  @TestMethod
  public readsTheReplyWhoseRequestsItLists(): void {
    const reply = { chatId: "c1", afterId: "a1", messageId: "m1" };

    Assert.areEqual(JSON.stringify(reply), JSON.stringify(ApprovalListParams.fromJson(reply).toJson()));
    Assert.areEqual("m1", new ApprovalListParams("c1", null, "m1").messageId);
    Assert.isNull(new ApprovalListParams("c1", "a1").messageId);
    Assert.isNull(ApprovalListParams.fromJson({ chatId: "c1", messageId: null }).messageId);
  }

  @TestMethod
  public refusesABlankChatOrId(): void {
    Assert.throws(() => new ApprovalListParams(String.empty), ArgumentException);
    Assert.throws(() => new ApprovalListParams("c1", " "), ArgumentException);
    Assert.throws(() => new ApprovalListParams("c1", null, " "), ArgumentException);
    Assert.throws(() => ApprovalListParams.fromJson({ chatId: "c1", afterId: 7 }), JsonException);
    Assert.throws(() => ApprovalListParams.fromJson({ chatId: "c1", messageId: 7 }), JsonException);
  }
}
