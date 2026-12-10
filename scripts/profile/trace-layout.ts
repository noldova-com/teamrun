/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProfileNode } from "./profile.node.ts";

export class TraceLayout {
  public readonly start: number;
  public readonly milliseconds: number;
  public readonly cause: ProfileNode | null;

  public constructor(start: number, milliseconds: number, cause: ProfileNode | null) {
    this.start = start;
    this.milliseconds = milliseconds;
    this.cause = cause;
  }
}
