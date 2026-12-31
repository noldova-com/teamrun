/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, type Provider } from "@noldova/teamrun.protocol";

import { FailedCheck } from "../../../src/app/models/failed-check";
import { RowProvider } from "../../fixtures/row-provider.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("FailedCheck", () => {
  it("is a provider's latest check until another one ends", () => {
    const checkedAt = (time: string): Provider => RowProvider.of("a1", "codex", "Work", AuthStatus.Unknown).withCheck(AuthStatus.Unknown, null, null, time, null);
    const failed = new FailedCheck("No connection", SampleData.timestamp);

    expect([failed.message, failed.isLatestOf(checkedAt(SampleData.timestamp)), failed.isLatestOf(checkedAt("2027-01-01T00:00:00.000Z"))])
      .toEqual(["No connection", true, false]);
  });
});
