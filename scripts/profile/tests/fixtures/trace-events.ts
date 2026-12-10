/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";

export class TraceEvents {
  public static thread(tid: number, name: string): JsonObject {
    return { name: "thread_name", ph: "M", pid: 1, tid, ts: 0, args: { name } };
  }

  public static frame(tid: number, ts: number): JsonObject {
    return { name: "BeginMainThreadFrame", ph: "I", pid: 1, tid, ts };
  }

  public static layout(tid: number, ph: string, ts: number, dur: number | null, cause: string | null): JsonObject {
    const timed: JsonObject = Object.isNull(dur) ? { name: "Layout", ph, pid: 1, tid, ts } : { name: "Layout", ph, pid: 1, tid, ts, dur };
    return Object.isNull(cause) ? timed : { ...timed, args: TraceEvents.stack(cause) };
  }

  private static stack(functionName: string): JsonObject {
    return { beginData: { stackTrace: [{ functionName, url: "app://window/chunk.js", lineNumber: 10, columnNumber: 6 }] } };
  }
}
