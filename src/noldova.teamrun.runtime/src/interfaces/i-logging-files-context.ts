/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleLog } from "@noldova/desktop.runtime";

import type { IFilesContext } from "./i-files-context.js";

export interface ILoggingFilesContext extends IFilesContext {
  readonly log: IModuleLog;
}
