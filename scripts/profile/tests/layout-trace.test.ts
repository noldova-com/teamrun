/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { LayoutTrace } from "../layout-trace.ts";
import { ProfileException } from "../profile.exception.ts";
import { TraceEvents } from "./fixtures/trace-events.ts";

describe("LayoutTrace", () => {
  it("reads the layouts of the renderer main thread with the most, whole or begun and ended, the script that forced each, and the frames they fall in", () => {
    const trace = LayoutTrace.parse(JSON.stringify({ traceEvents: [
      TraceEvents.thread(10, "CrRendererMain"), TraceEvents.thread(11, "CrRendererMain"), TraceEvents.thread(12, "Compositor"), "not an event",
      { name: "thread_name", ph: "M", pid: 1, tid: 13, ts: 0 }, TraceEvents.frame(10, 30_000), TraceEvents.frame(10, 0), TraceEvents.frame(10, 20_000),
      TraceEvents.layout(10, "X", 1000, 2000, "measure"),
      TraceEvents.layout(10, "X", 5000, 1000, null),
      { ...TraceEvents.layout(10, "X", 8000, 500, null), args: { beginData: {} } },
      TraceEvents.layout(10, "B", 22_000, null, "keepClamp"),
      TraceEvents.layout(10, "E", 23_500, null, null),
      TraceEvents.layout(10, "E", 24_000, null, null),
      TraceEvents.layout(11, "X", 1000, null, null),
      TraceEvents.layout(12, "X", 1000, 1000, null),
      TraceEvents.layout(12, "X", 2000, 1000, null)
    ] }));

    assert.deepEqual(trace.layouts.map(t => [t.start, t.milliseconds, Object.isNull(t.cause) ? null : t.cause.label]),
      [[1, 2, "measure@chunk.js:10:5"], [5, 1, null], [8, 0.5, null], [22, 1.5, "keepClamp@chunk.js:10:5"]]);
    assert.deepEqual(trace.frames.map(t => [t.start, t.milliseconds, t.layouts.length]), [[0, 20, 3], [20, 10, 1]]);
  });

  it("reads a bare array of events, and a trace with no layouts as none and no frames", () => {
    const trace = LayoutTrace.parse(JSON.stringify([TraceEvents.thread(10, "CrRendererMain"), TraceEvents.frame(10, 0), TraceEvents.frame(10, 16_000)]));

    assert.deepEqual([trace.layouts, trace.frames], [[], []]);
  });

  it("refuses a file that isn't a trace", () => {
    assert.throws(() => LayoutTrace.parse(JSON.stringify({ nodes: [] })), ProfileException);
    assert.throws(() => LayoutTrace.parse("7"), ProfileException);
  });
});
