/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ShellTime } from "./shell-time.ts";

export class ShellTimes {
  private readonly times: ShellTime[] = [];

  public add(time: ShellTime): void {
    this.times.push(time);
  }

  public format(): string {
    const sorted = this.times.toSorted((a, b) => a.seconds - b.seconds);
    const middle = sorted[Math.floor((sorted.length - 1) / 2)];
    const longest = sorted.at(-1);
    if (Object.isUndefined(middle) || Object.isUndefined(longest))
      return "The watch saw no new PowerShell get ready (#1385)";
    return `New PowerShells of the watch that got ready: ${sorted.length}, after a median of ${middle.seconds.toFixed(1)} s and at most ${longest.seconds.toFixed(1)} s, at ${new Date(longest.moment).toISOString()} (#1385)`;
  }
}
