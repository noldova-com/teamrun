/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISiteConsoleMessage } from "./i-site-console-message.ts";
import type { ISiteResponse } from "./i-site-response.ts";
import type { ISiteViewportSize } from "./i-site-viewport-size.ts";
import type { ISiteWaitOptions } from "./i-site-wait-options.ts";

export interface ISitePage {
  on(event: "console", listener: (message: ISiteConsoleMessage) => void): void;
  on(event: "pageerror", listener: (error: Error) => void): void;
  goto(url: string): Promise<ISiteResponse | null>;
  waitForFunction(expression: string, argument: undefined, options: ISiteWaitOptions): Promise<unknown>;
  evaluate(expression: string): Promise<unknown>;
  setViewportSize(size: ISiteViewportSize): Promise<void>;
  close(): Promise<void>;
}
