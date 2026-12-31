/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SameList {
  public static of(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((t, index) => t === second[index]);
  }
}
