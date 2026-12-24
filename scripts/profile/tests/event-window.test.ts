/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { EventWindow } from "../event-window.ts";

describe("EventWindow", () => {
  it("keeps the events that started at or after the scenario's start and leaves out those an earlier scenario's input started", () => {
    const events = [{ duration: 3384, startTime: 5918 }, { duration: 1856, startTime: 7446.5 },
      { duration: 56, startTime: 9225 }, { duration: 24, startTime: 9300 }];

    assert.deepEqual(EventWindow.startedSince(events, 9225), [{ duration: 56, startTime: 9225 }, { duration: 24, startTime: 9300 }]);
  });

  it("keeps the long frames that started within the scenario, whole, and leaves out the one the profiler's own start held", () => {
    const frames = [{ duration: 180, startTime: 9040, blocking: 130, scripts: [] }, { duration: 60, startTime: 9225, blocking: 10, scripts: [] }];

    assert.deepEqual(EventWindow.startedSince(frames, 9225), [{ duration: 60, startTime: 9225, blocking: 10, scripts: [] }]);
  });
});
