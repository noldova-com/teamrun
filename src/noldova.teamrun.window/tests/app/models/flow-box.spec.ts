/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FlowBox } from "../../../src/app/models/flow-box";

describe("FlowBox", () => {
  it("keeps a box's left, top, width and height", () => {
    const box = new FlowBox(10, 20, 30, 40);

    expect([box.left, box.top, box.width, box.height]).toEqual([10, 20, 30, 40]);
  });
});
