/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Reporter } from "playwright/types/testReporter";

import { LaunchedApps } from "./launched-apps.ts";
import { StartedTests } from "./started-tests.ts";

export default class LeftoversReporter implements Reporter {
  public static linesOf(apps: string = LaunchedApps.FOLDER, started: string = StartedTests.FILE): readonly string[] {
    const unfinished = StartedTests.takeUnfinished(started);
    return [
      ...Object.isNull(unfinished) ? [] : [`The run ended while a test was still running: ${unfinished}`],
      ...LaunchedApps.endLeftovers(apps).map(t => `Ended TeamRun app ${t} and its process group, which a stopped test left running.`)
    ];
  }

  public onEnd(): void {
    for (const line of LeftoversReporter.linesOf())
      console.error(line);
  }

  public printsToStdio(): boolean {
    return false;
  }
}
