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
import { OrganizationReportParams } from "@noldova/teamrun.protocol";

@TestClass
export class OrganizationReportParamsTests {
  @TestMethod
  public roundTripsThroughJsonAndReadsAMissingOrganizationAsNone(): void {
    const value = OrganizationReportParams.fromJson({ teammateId: "lead", reportId: "grok", organizationId: "org-1" });

    Assert.areEqual(JSON.stringify({ teammateId: "lead", reportId: "grok", organizationId: "org-1" }), JSON.stringify(value.toJson()));
    Assert.isNull(OrganizationReportParams.fromJson({ teammateId: "lead", reportId: "grok" }).organizationId);
    Assert.isNull(OrganizationReportParams.fromJson({ teammateId: "lead", reportId: "grok", organizationId: null }).organizationId);
    Assert.isNull(new OrganizationReportParams("lead", "grok").organizationId);
  }

  @TestMethod
  public refusesBlankIdsAndReportsThemAtTheirPath(): void {
    Assert.throws(() => new OrganizationReportParams(" ", "grok"), ArgumentException);
    Assert.throws(() => new OrganizationReportParams("lead", " "), ArgumentException);
    Assert.throws(() => new OrganizationReportParams("lead", "grok", " "), ArgumentException);
    Assert.areEqual("$.reportId", Assert.throws(() => OrganizationReportParams.fromJson({ teammateId: "lead", reportId: " " }), JsonException).path);
    Assert.areEqual("$.organizationId", Assert.throws(() => OrganizationReportParams.fromJson({ teammateId: "lead", reportId: "grok", organizationId: " " }),
      JsonException).path);
  }
}
