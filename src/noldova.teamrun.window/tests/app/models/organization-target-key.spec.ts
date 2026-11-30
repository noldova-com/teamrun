/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationTarget } from "@noldova/teamrun.protocol";

import { OrganizationTargetKey } from "../../../src/app/models/organization-target-key";

describe("OrganizationTargetKey", () => {
  it("names a target by its kind and id, with an empty id for one that has none", () => {
    expect([OrganizationTarget.teammate("ada"), OrganizationTarget.department("design"), OrganizationTarget.leaders, OrganizationTarget.everyone]
      .map(t => OrganizationTargetKey.of(t))).toEqual(["Teammate:ada", "Department:design", "Leaders:", "Everyone:"]);
  });
});
