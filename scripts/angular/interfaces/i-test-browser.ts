/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserOptions } from "./i-browser-options.ts";

export interface ITestBrowser {
  readonly options: IBrowserOptions;
}
