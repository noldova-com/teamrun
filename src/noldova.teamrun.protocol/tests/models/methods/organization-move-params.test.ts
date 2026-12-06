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
import { Organization, OrganizationMoveParams } from "@noldova/teamrun.protocol";

@TestClass
export class OrganizationMoveParamsTests {
  @TestMethod
  public preservesItsFieldsAndRejectsMalformedValues(): void {
    const json = new OrganizationMoveParams("o1", 2).toJson();

    Assert.areEqual(JSON.stringify({ organizationId: "o1", order: 2 }), JSON.stringify(OrganizationMoveParams.fromJson(json).toJson()));
    Assert.areEqual("$.input.order", Assert.throws(() => OrganizationMoveParams.fromJson({ ...json, order: "last" }, "$.input"), JsonException).path);
    Assert.areEqual("$.input.organizationId", Assert.throws(() => OrganizationMoveParams.fromJson({ order: 0 }, "$.input"), JsonException).path);
  }

  @TestMethod
  public validatesConstructorArguments(): void {
    Assert.areEqual("organizationId", Assert.throws(() => new OrganizationMoveParams(" ", 0), ArgumentException).parameterName);
    Assert.areEqual("order", Assert.throws(() => new OrganizationMoveParams("o1", -1), ArgumentException).parameterName);
    Assert.areEqual("order", Assert.throws(() => new OrganizationMoveParams("o1", 1.5), ArgumentException).parameterName);
    Assert.areEqual("order", Assert.throws(() => Organization.validateOrder(Number.MAX_SAFE_INTEGER + 1), ArgumentException).parameterName);
    Assert.areEqual(0, new OrganizationMoveParams("o1", 0).order);
  }
}
