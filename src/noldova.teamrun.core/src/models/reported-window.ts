/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ReportedWindow {
  public readonly tokens: number;
  public readonly endedAt: string | null;

  public constructor(tokens: number, endedAt: string | null) {
    this.tokens = tokens;
    this.endedAt = endedAt;
  }

  public newestWith(other: ReportedWindow | null): ReportedWindow {
    if (Object.isNull(other) || Object.isNull(other.endedAt))
      return this;
    return Object.isNull(this.endedAt) || this.endedAt < other.endedAt ? other : this;
  }
}
