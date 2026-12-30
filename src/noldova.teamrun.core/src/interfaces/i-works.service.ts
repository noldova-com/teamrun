/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkClearParams, WorkList } from "@noldova/teamrun.protocol";

export interface IWorksService {
  listAsync(): Promise<WorkList>;
  clearAsync(params: WorkClearParams): Promise<void>;
}
