/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FocusedTask {
  public readonly taskId: string;
  public readonly others: readonly string[];

  public constructor(taskId: string, others: readonly string[]) {
    this.taskId = taskId;
    this.others = others;
  }
}
