/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { LocalToolCall } from "../../models/local-tool-call.js";
import type { LocalToolResult } from "../../models/local-tool-result.js";

export class LocalRepeats {
  private last: string | null = null;
  private times: number = 0;

  public add(calls: readonly LocalToolCall[], results: readonly LocalToolResult[]): number {
    const step = JSON.stringify([calls.map(t => [t.name, LocalRepeats.sorted(t.input)]),
      results.map(t => [t.output, t.isError, t.isDenied, t.images.map(image => image.imageUrl)])]);
    this.times = step === this.last ? this.times + 1 : 1;
    this.last = step;
    return this.times;
  }

  private static sorted(value: unknown): unknown {
    if (Array.isArray(value))
      return value.map(t => LocalRepeats.sorted(t));
    if (typeof value !== "object" || Object.isNull(value))
      return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1).map(([key, t]) => [key, LocalRepeats.sorted(t)]));
  }
}
