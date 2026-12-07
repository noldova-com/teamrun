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
import { ApprovalPendingParams } from "@noldova/teamrun.protocol";

@TestClass
export class ApprovalPendingParamsTests {
  @TestMethod
  public readsTheIdToReadOnAfterForPendingApprovalsOrNoneFromNull(): void {
    Assert.areEqual(JSON.stringify({ afterId: "a1" }), JSON.stringify(ApprovalPendingParams.fromJson({ afterId: "a1" }).toJson()));
    Assert.isNull(ApprovalPendingParams.fromJson(null).afterId);
    Assert.isNull(ApprovalPendingParams.fromJson({ afterId: null }).afterId);
    Assert.throws(() => new ApprovalPendingParams(" "), ArgumentException);
    Assert.throws(() => ApprovalPendingParams.fromJson({}), JsonException);
  }
}
