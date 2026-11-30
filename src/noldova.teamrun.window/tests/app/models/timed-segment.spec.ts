/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TimedSegment } from "../../../src/app/models/timed-segment";

describe("TimedSegment", () => {
  it("keeps a segment's key and when it came", () => {
    const made = new TimedSegment(3, 1500);

    expect([made.key, made.at]).toEqual([3, 1500]);
  });
});
