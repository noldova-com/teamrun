/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IProcessSession } from "./i-process-session.ts";

export interface IProcessBrowser {
  newBrowserCDPSession(): Promise<IProcessSession>;
}
