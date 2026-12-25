/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TimedSlot } from "../../../src/app/models/timed-slot";

describe("TimedSlot", () => {
  it("keeps a slot's id and when its line came", () => {
    const made = new TimedSlot("request-b-1", 1500);

    expect([made.id, made.at]).toEqual(["request-b-1", 1500]);
  });
});
