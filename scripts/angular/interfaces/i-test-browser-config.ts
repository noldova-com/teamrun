/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITestBrowser } from "./i-test-browser.ts";

export interface ITestBrowserConfig<T extends ITestBrowser> {
  readonly test?: {
    readonly browser?: {
      provider?: T | undefined;
    } | undefined;
  } | undefined;
}
