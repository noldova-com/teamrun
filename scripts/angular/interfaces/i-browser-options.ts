/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserLaunch } from "./i-browser-launch.ts";

export interface IBrowserOptions {
  readonly launchOptions?: IBrowserLaunch | undefined;
}
