/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PanStep } from "../../../src/app/models/pan-step";

describe("PanStep", () => {
  it("keeps a pan's x and y step", () => {
    const made = new PanStep(12, -8);

    expect([made.x, made.y]).toEqual([12, -8]);
  });
});
