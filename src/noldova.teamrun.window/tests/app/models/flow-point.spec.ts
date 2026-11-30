/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FlowPoint } from "../../../src/app/models/flow-point";

describe("FlowPoint", () => {
  it("keeps a point's x and y", () => {
    const point = new FlowPoint(3, 4);

    expect([point.x, point.y]).toEqual([3, 4]);
  });
});
