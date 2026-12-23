/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LinePlace } from "../../../src/app/models/line-place";

describe("LinePlace", () => {
  it("continues the place before it only for the same reply, carried over, after a place that wasn't active", () => {
    const before = new LinePlace("m1", false, false, true);
    const active = new LinePlace("m1", false, true, true);

    expect(new LinePlace("m1", true, false, true).continues(before)).toBe(true);
    expect(new LinePlace("m1", true, true, false).continues(before)).toBe(true);
    expect(new LinePlace("m2", true, false, true).continues(before)).toBe(false);
    expect(new LinePlace("m1", false, false, true).continues(before)).toBe(false);
    expect(new LinePlace("m1", true, false, true).continues(active)).toBe(false);
  });

  it("tells whether the reply at its place works", () => {
    expect([new LinePlace("m1", false, false, true).isWorking, new LinePlace("m1", false, false, false).isWorking]).toEqual([true, false]);
  });
});
