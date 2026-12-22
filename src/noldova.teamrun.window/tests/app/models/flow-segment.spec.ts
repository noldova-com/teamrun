/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FlowPoint } from "../../../src/app/models/flow-point";
import { FlowSegment } from "../../../src/app/models/flow-segment";

describe("FlowSegment", () => {
  it("cuts a route at its corners, each part with its length, its angle and the length before it, keyed by its place among the route's parts", () => {
    const segments = FlowSegment.along([new FlowPoint(10, 0), new FlowPoint(10, 20), new FlowPoint(40, 20), new FlowPoint(40, 5)]);

    expect(segments.map(t => [t.start.x, t.start.y, t.length, t.angle, t.before, t.key])).toEqual([
      [10, 0, 20, Math.PI / 2, 0, "1/4"], [10, 20, 30, 0, 20, "2/4"], [40, 20, 15, -Math.PI / 2, 50, "3/4"]]);
  });
});
