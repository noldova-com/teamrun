/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class TaskStart {
  public readonly taskId: string;
  public readonly command: string;
  public readonly stop: () => Promise<void>;
  public readonly subAgentId: string | null;
  public readonly hasOwnStop: boolean;
  public readonly description: string | null;
  public readonly leftSince: string | null;

  public constructor(taskId: string, command: string, stop: () => Promise<void>, subAgentId: string | null = null, hasOwnStop: boolean = true,
    description: string | null = null, leftSince: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(taskId, Resources.taskIdParameterName);
    ArgumentException.throwIfNullOrWhitespace(command, Resources.commandParameterName);

    this.taskId = taskId;
    this.command = command;
    this.stop = stop;
    this.subAgentId = String.isNullOrWhitespace(subAgentId) ? null : subAgentId;
    this.hasOwnStop = hasOwnStop;
    this.description = String.isNullOrWhitespace(description) ? null : description;
    this.leftSince = leftSince;
  }

  public get isLeft(): boolean {
    return !Object.isNull(this.leftSince);
  }

  public get commandId(): string {
    return this.isLeft && this.taskId.endsWith(Resources.leftTaskSuffix) ? this.taskId.slice(0, -Resources.leftTaskSuffix.length) : this.taskId;
  }

  public static leftBy(commandId: string, command: string, since: string, stop: () => Promise<void>, description: string | null = null): TaskStart {
    return new TaskStart(`${commandId}${Resources.leftTaskSuffix}`, command, stop, null, true, description, since);
  }
}
