/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TraceLayout } from "./trace-layout.ts";

export class TraceFrame {
  public readonly start: number;
  public readonly milliseconds: number;
  public readonly layouts: readonly TraceLayout[];

  public constructor(start: number, milliseconds: number, layouts: readonly TraceLayout[]) {
    this.start = start;
    this.milliseconds = milliseconds;
    this.layouts = layouts;
  }
}
