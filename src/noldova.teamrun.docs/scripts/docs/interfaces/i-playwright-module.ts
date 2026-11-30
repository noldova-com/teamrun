/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPlaywrightBrowsers } from "./i-playwright-browsers.ts";

export interface IPlaywrightModule {
  readonly default: IPlaywrightBrowsers;
}
