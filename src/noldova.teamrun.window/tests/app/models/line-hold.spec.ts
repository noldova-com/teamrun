/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LineHold } from "../../../src/app/models/line-hold";

describe("LineHold", () => {
  it("follows the hold before it only for the same run of the same reply, while its line can stay", () => {
    const before = new LineHold("m1", 4, true, false);

    expect(new LineHold("m1", 4, false, true).follows(before)).toBe(true);
    expect(new LineHold("m1", 4, false, false).follows(before)).toBe(false);
    expect(new LineHold("m2", 4, false, true).follows(before)).toBe(false);
    expect(new LineHold("m1", 7, false, true).follows(before)).toBe(false);
    expect(new LineHold("m1", null, false, true).follows(before)).toBe(false);
  });

  it("tells whether the live line stands", () => {
    expect([new LineHold("m1", 4, true, false).isShown, new LineHold("m1", 4, false, true).isShown]).toEqual([true, false]);
  });
});
