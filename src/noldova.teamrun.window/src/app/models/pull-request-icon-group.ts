/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ReferenceState } from "@noldova/git.hosting.protocol";

export class PullRequestIconGroup {
  public readonly state: ReferenceState;
  public readonly count: number;
  public readonly mask: string;
  public readonly color: string;

  public constructor(state: ReferenceState, count: number, mask: string, color: string) {
    this.state = state;
    this.count = count;
    this.mask = mask;
    this.color = color;
  }
}
