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
import { ApprovalContentReadParams } from "@noldova/teamrun.protocol";

@TestClass
export class ApprovalContentReadParamsTests {
  private static readonly path: string = "$.\"payload\".\"input\"";

  @TestMethod
  public namesAClippedValueAndWhereToReadFromThroughJson(): void {
    const json = { approvalId: "a1", path: ApprovalContentReadParamsTests.path, offset: 4_096 };
    const params = ApprovalContentReadParams.fromJson(json);

    Assert.areEqual("a1", params.approvalId);
    Assert.areEqual(ApprovalContentReadParamsTests.path, params.path);
    Assert.areEqual(4_096, params.offset);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(params.toJson()));
  }

  @TestMethod
  public rejectsInvalidValues(): void {
    Assert.throws(() => new ApprovalContentReadParams(" ", ApprovalContentReadParamsTests.path, 0), ArgumentException);
    Assert.throws(() => new ApprovalContentReadParams("a1", "payload", 0), ArgumentException);
    Assert.throws(() => new ApprovalContentReadParams("a1", ApprovalContentReadParamsTests.path, -1), ArgumentOutOfRangeException);
    Assert.throws(() => new ApprovalContentReadParams("a1", ApprovalContentReadParamsTests.path, 0.5), ArgumentOutOfRangeException);
    Assert.throws(() => ApprovalContentReadParams.fromJson({ approvalId: "a1", path: ApprovalContentReadParamsTests.path }), JsonException);
  }
}
