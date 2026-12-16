/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class SameContent {
  public static of(held: unknown, next: unknown): boolean {
    if (Object.is(held, next))
      return true;
    if (typeof held !== "object" || typeof next !== "object" || Object.isNull(held) || Object.isNull(next))
      return false;
    if (held instanceof Date && next instanceof Date)
      return held.getTime() === next.getTime();
    const parts = SameContent.partsOf(held);
    const others = SameContent.partsOf(next);
    return parts.length === others.length && parts.every((t, index) => SameContent.of(t, others[index]));
  }

  private static partsOf(value: object): readonly unknown[] {
    return Array.isArray(value) ? value : value instanceof Map || value instanceof Set ? [...value] : Object.entries(value).flat();
  }
}
