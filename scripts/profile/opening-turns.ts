/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningTurns {
  public static orderOf<T>(versions: readonly T[], turn: number): readonly T[] {
    const first = Math.floor((turn - 1) / 2) % versions.length;
    const order = [...versions.slice(first), ...versions.slice(0, first)];
    return turn % 2 === 1 ? order : order.toReversed();
  }
}
