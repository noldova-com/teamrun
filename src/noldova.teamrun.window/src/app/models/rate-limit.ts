/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { HostingNames } from "@noldova/git.hosting.protocol";

export class RateLimit {
  private endsAt: number = 0;
  private reason: string = "";

  public get until(): number {
    return this.endsAt;
  }

  public get failure(): string {
    return this.reason;
  }

  public extend(error: Error): boolean {
    const until: unknown = error instanceof RuntimeRequestException ? error.details?.[HostingNames.rateLimitedUntilDetail] : undefined;
    if (!Object.isNumber(until) || !Number.isSafeInteger(until) || until <= this.endsAt)
      return false;
    this.endsAt = until;
    this.reason = error.message;
    return true;
  }
}
