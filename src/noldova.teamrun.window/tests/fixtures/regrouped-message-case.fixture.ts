/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RegroupedMessageCase {
  public constructor(public readonly name: string, public readonly clicks: readonly string[], public readonly expanded: string, public readonly texts: number) {
  }
}
