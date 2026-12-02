/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LaunchedApps } from "./launched-apps.ts";

export default function globalTeardown(): void {
  for (const pid of LaunchedApps.endLeftovers())
    console.error(`Ended TeamRun app ${pid} and its process group, which a stopped test left running.`);
}
