/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";

import { LeftWorkRunningException } from "../../exceptions/left-work-running.exception.js";
import type { ITaskListener } from "../../interfaces/i-task-listener.js";
import type { LeftWork } from "../../models/left-work.js";
import { TaskEnd } from "../../models/task-end.js";
import { TaskStart } from "../../models/task-start.js";
import { Resources } from "../../resources.js";

export class LeftTask {
  private readonly listener: ITaskListener;
  private readonly work: LeftWork;
  private isStopped: boolean = false;

  private constructor(listener: ITaskListener, work: LeftWork) {
    this.listener = listener;
    this.work = work;
  }

  public static async followAsync(listener: ITaskListener, commandId: string, command: string, launched: number, leaving: Promise<LeftWork | null>,
    description: string | null = null): Promise<void> {
    const work = await leaving;
    if (Object.isNull(work))
      return;
    const task = new LeftTask(listener, work);
    await task.listAsync(TaskStart.leftBy(commandId, command, new Date(launched).toISOString(), () => task.stopAsync(), description));
  }

  private async listAsync(start: TaskStart): Promise<void> {
    await this.listener.onTaskStartedAsync(start);
    this.work.onOutput(text => this.listener.onTaskOutput(start.taskId, text));
    const isGone = await this.work.ended;
    await this.listener.onTaskEndedAsync(isGone ? new TaskEnd(start.taskId, this.isStopped ? BackgroundTaskStatus.Stopped : BackgroundTaskStatus.Ended)
      : new TaskEnd(start.taskId, BackgroundTaskStatus.Ended, null, Resources.leftWorkLost));
  }

  private async stopAsync(): Promise<void> {
    this.isStopped = true;
    const running = await this.work.stopAsync();
    if (running.length > 0)
      throw new LeftWorkRunningException(running);
  }
}
