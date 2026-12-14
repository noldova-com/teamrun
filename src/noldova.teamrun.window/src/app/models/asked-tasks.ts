/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AskedTasks {
  public readonly conversationId: string;
  public readonly taskIds: readonly string[];
  public readonly newestId: string;

  public constructor(conversationId: string, taskIds: readonly string[], newestId: string) {
    this.conversationId = conversationId;
    this.taskIds = taskIds;
    this.newestId = newestId;
  }
}
