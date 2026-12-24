/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TaskEnd } from "../models/task-end.js";
import type { TaskStart } from "../models/task-start.js";

export interface ITaskListener {
  onTaskStartedAsync(start: TaskStart): Promise<void>;
  onTaskOutput(taskId: string, text: string): void;
  onTaskEndedAsync(end: TaskEnd): Promise<void>;
}
