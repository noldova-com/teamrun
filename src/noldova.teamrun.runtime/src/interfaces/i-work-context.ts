/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkItem } from "@noldova/desktop.runtime";

export interface IWorkContext {
  beginWork(description: string): WorkItem;
}
