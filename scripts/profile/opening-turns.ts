/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningTurns {
  public static orderOf<T>(versions: readonly T[], turn: number): readonly T[] {
    const first = (turn - 1) % versions.length;
    const order = [...versions.slice(first), ...versions.slice(0, first)];
    return [...order.slice(0, -2), ...order.slice(-2).toReversed()];
  }
}
