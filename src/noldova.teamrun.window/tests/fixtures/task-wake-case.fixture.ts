/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WakeTask } from "../../src/app/models/wake-task";

export class TaskWakeCase {
  public readonly kind: string;
  public readonly task: WakeTask;

  public constructor(kind: string, task: WakeTask) {
    this.kind = kind;
    this.task = task;
  }
}
