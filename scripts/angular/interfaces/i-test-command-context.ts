/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITestPage } from "./i-test-page.ts";
import type { IVitestPluginContext } from "./i-vitest-plugin-context.ts";

export interface ITestCommandContext {
  readonly project: IVitestPluginContext;
  readonly page: ITestPage;
}
