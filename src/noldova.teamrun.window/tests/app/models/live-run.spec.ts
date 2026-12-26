/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { LiveRun } from "../../../src/app/models/live-run";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("LiveRun", () => {
  const first = new ActivityEntry(SampleData.detail(1, DetailKind.Command, "> ls"), null);
  const second = new ActivityEntry(SampleData.detail(2, DetailKind.Command, "> pwd"), null);
  const steps = [first, second];

  it("lists every step but the one on the live line", () => {
    expect(new LiveRun("m1", 1, steps, 2, false).stepsAfter(null, [])).toEqual([first]);
    expect(new LiveRun("m1", 1, steps, 2, true).stepsAfter(null, [])).toEqual([first]);
    expect(new LiveRun("m1", 1, steps, null, false).stepsAfter(null, [])).toEqual(steps);
  });

  it("keeps the live line's step in the list only where the same run was open before, stays open and listed it", () => {
    const open = new LiveRun("m1", 1, steps, 2, true);

    expect(new LiveRun("m1", 1, steps, 1, true).stepsAfter(open, [first])).toEqual(steps);
    expect(new LiveRun("m1", 1, steps, 1, true).stepsAfter(open, [second])).toEqual([second]);
    expect(new LiveRun("m1", 1, steps, 1, false).stepsAfter(open, [first])).toEqual([second]);
    expect(new LiveRun("m1", 1, steps, 1, true).stepsAfter(new LiveRun("m1", 1, steps, 2, false), [first])).toEqual([second]);
    expect(new LiveRun("m2", 1, steps, 1, true).stepsAfter(open, [first])).toEqual([second]);
    expect(new LiveRun("m1", 3, steps, 1, true).stepsAfter(open, [first])).toEqual([second]);
  });
});
