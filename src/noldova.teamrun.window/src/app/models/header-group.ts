/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class HeaderGroup {
  public readonly members: readonly Message[];
  public readonly workers: readonly Message[];
  public readonly unreadBefore: number | null;

  public constructor(members: readonly Message[], workers: readonly Message[], unreadBefore: number | null = null) {
    this.members = members;
    this.workers = workers;
    this.unreadBefore = unreadBefore;
  }
}
