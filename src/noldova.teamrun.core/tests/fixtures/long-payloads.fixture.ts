/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

export class LongPayloads {
  public static changesOf(last: string): JsonValue[] {
    return Array.from({ length: 60 }, (_, i) => ({ path: i < 59 ? LongPayloads.pathOf(i, last) : LongPayloads.pathOf(null, last), kind: "add", diff: null }));
  }

  public static itemsWith(last: JsonValue): JsonValue[] {
    return [...Array.from({ length: 100 }, (_, i) => ({ name: `an item of the list ${i}` })), last];
  }

  public static stepsOf(last: readonly string[]): JsonValue[] {
    return [...Array.from({ length: 60 }, () => "Completed"), ...last]
      .map((status, i) => ({ text: `Step ${i} of a plan long enough to be kept apart`, status, activeText: null }));
  }

  private static pathOf(index: number | null, last: string): string {
    if (last === " ")
      return last;
    return Object.isNull(index) ? `/${"long/".repeat(20)}${last}` : `src/part-${index}.ts`;
  }
}
