/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkEntry } from "./work-entry";

export class FollowerEntries {
  public constructor(public readonly isLastTextOnly: boolean, public readonly entries: readonly WorkEntry[]) {
  }
}
