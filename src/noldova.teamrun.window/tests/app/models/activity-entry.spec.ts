/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ActivityEntry", () => {
  it("keeps a detail and its result, or no result while none came", () => {
    const call = new MessageDetail(0, DetailKind.Command, "> ls", null, SampleData.timestamp);
    const output = new MessageDetail(1, DetailKind.Note, "a.ts", null, SampleData.timestamp);

    expect([new ActivityEntry(call, output), new ActivityEntry(call, null)].map(t => [t.detail, t.result])).toEqual([[call, output], [call, null]]);
  });
});
