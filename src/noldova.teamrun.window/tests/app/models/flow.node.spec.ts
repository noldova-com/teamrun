/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FlowBox } from "../../../src/app/models/flow-box";
import { FlowPoint } from "../../../src/app/models/flow-point";
import { FlowNode } from "../../../src/app/models/flow.node";

describe("FlowNode", () => {
  it("keeps a node's key, its parent's key or none, its box and its link up", () => {
    const box = new FlowBox(0, 0, 10, 10);
    const uplink = [new FlowPoint(5, 0), new FlowPoint(5, -10)];

    expect([new FlowNode("a", "root", box, uplink), new FlowNode("root", null, box, [])].map(t => [t.key, t.parentKey, t.box, t.uplink]))
      .toEqual([["a", "root", box, uplink], ["root", null, box, []]]);
  });
});
