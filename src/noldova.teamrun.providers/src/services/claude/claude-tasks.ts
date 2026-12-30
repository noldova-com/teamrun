/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKTaskNotificationMessage, SDKTaskStartedMessage, SDKTaskUpdatedMessage } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type ILog, type ITimer, type ITurnListener, MovableCommand, NodeTimer, TaskEnd, TaskStart, TurnWake } from "@noldova/teamrun.core";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";

import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { ForegroundClaudeTask } from "../../models/foreground-claude-task.js";
import { RunningClaudeTask } from "../../models/running-claude-task.js";
import { Resources } from "../../resources.js";
import { FailureDescriber } from "../failure-describer.js";
import { TaskOutputFollower } from "../task-output-follower.js";
import { TaskOutputReader } from "../task-output.reader.js";

export class ClaudeTasks {
  private readonly timer: ITimer;
  private readonly interval: number;
  private readonly commands: Map<string, string> = new Map();
  private readonly foreground: Map<string, ForegroundClaudeTask> = new Map();
  private readonly running: Map<string, RunningClaudeTask> = new Map();
  private readonly movedCalls: Set<string> = new Set();
  private readonly cut: Map<string, RunningClaudeTask> = new Map();
  private activity: (() => void) | null = null;
  private endReason: string | null = null;

  public constructor(timer: ITimer = new NodeTimer(), interval: number = Resources.taskOutputFollowInterval) {
    this.timer = timer;
    this.interval = interval;
  }

  public get hasRunning(): boolean {
    return this.running.size > 0;
  }

  public get endedByTeamRun(): readonly string[] {
    return [...this.cut.keys()];
  }

  public endedStartedBefore(entryId: string): readonly string[] {
    return [...this.cut].filter(([, task]) => task.startedBefore(entryId)).map(([line]) => line);
  }

  public noteEntry(entryId: string): void {
    for (const task of this.running.values())
      task.noteEntry(entryId);
  }

  public watch(activity: () => void): void {
    this.activity = activity;
  }

  public noteCommand(toolUseId: string, command: string): void {
    this.commands.set(toolUseId, command);
  }

  public noteResult(toolUseId: string, text: string): void {
    const path = Resources.claudeTaskOutputPattern.exec(text)?.[1];
    if (Object.isUndefined(path))
      return;
    for (const [taskId, task] of this.running) {
      if (task.toolUseId !== toolUseId || !Object.isNull(task.follower))
        continue;
      task.follower = new TaskOutputFollower(path, output => {
        this.activity?.();
        task.listener.onTaskOutput(taskId, output);
      }, this.timer, this.interval);
      task.follower.start();
    }
  }

  public callOf(taskId: string): string | null {
    return this.running.get(taskId)?.toolUseId ?? null;
  }

  public isRunningCall(toolUseId: string): boolean {
    return [...this.running.values()].some(t => t.toolUseId === toolUseId);
  }

  public takeMoved(toolUseId: string): boolean {
    return this.movedCalls.delete(toolUseId);
  }

  public async handleStartedAsync(message: SDKTaskStartedMessage, query: IClaudeQuery, listener: ITurnListener): Promise<void> {
    if (message.task_type === Resources.claudeMcpTaskType) {
      if (!Object.isUndefined(message.tool_use_id))
        this.movedCalls.add(message.tool_use_id);
      await this.startAsync(message, query, listener);
      return;
    }
    if (message.task_type !== Resources.claudeShellTaskType)
      return;
    if (message.is_backgrounded === true) {
      await this.startAsync(message, query, listener);
      return;
    }
    this.foreground.set(message.task_id, new ForegroundClaudeTask(message, listener));
    const toolUseId = message.tool_use_id;
    if (Object.isString(toolUseId))
      listener.onCommandMovable?.(new MovableCommand(toolUseId, () => query.backgroundTasks(toolUseId)));
  }

  public async handleUpdatedAsync(message: SDKTaskUpdatedMessage, query: IClaudeQuery): Promise<void> {
    const started = this.foreground.get(message.task_id);
    if (Object.isUndefined(started) || message.patch.is_backgrounded !== true)
      return;
    this.settle(message.task_id);
    await this.startAsync(started.message, query, started.listener);
  }

  public async handleNotificationAsync(message: SDKTaskNotificationMessage): Promise<TurnWake> {
    this.settle(message.task_id);
    const task = this.running.get(message.task_id);
    if (Object.isUndefined(task))
      return new TurnWake(message.task_id, null);
    this.running.delete(message.task_id);
    if (!Object.isNull(task.follower) && task.follower.reads(message.output_file))
      task.follower.finish();
    else {
      task.follower?.stop();
      const output = TaskOutputReader.readTail(message.output_file);
      if (output.length > 0)
        task.listener.onTaskOutput(message.task_id, output);
    }
    task.listener.onWakeOwed?.(message.task_id);
    const status = Resources.claudeTaskStatuses[message.status];
    const reason = status === BackgroundTaskStatus.Stopped ? this.cutReasonOf(message.task_id, task) : null;
    const code = Resources.claudeExitCodePattern.exec(message.summary)?.[1];
    await task.listener.onTaskEndedAsync(new TaskEnd(message.task_id, Object.isNull(reason) ? status : BackgroundTaskStatus.Ended,
      Object.isUndefined(code) ? null : Number(code), reason));
    return new TurnWake(message.task_id, task.command, false, task.description);
  }

  public async endAllAsync(wait: number, log: ILog | null = null, reason: string | null = null): Promise<void> {
    this.endReason ??= reason;
    const stops = Promise.all([...this.running.values()].map(task => task.stop().catch(() => undefined)));
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([stops, new Promise<void>(resolve => timer = setTimeout(resolve, wait))]);
    clearTimeout(timer);
    const running = [...this.running];
    this.running.clear();
    this.foreground.clear();
    for (const [, task] of running)
      task.follower?.finish();
    for (const [taskId, task] of running)
      try {
        await task.listener.onTaskEndedAsync(new TaskEnd(taskId, BackgroundTaskStatus.Ended, null, this.cutReasonOf(taskId, task)));
      }
      catch (error) {
        log?.write(Resources.formatClaudeTaskEndUnrecorded(taskId, FailureDescriber.describe(error)));
      }
  }

  private cutReasonOf(taskId: string, task: RunningClaudeTask): string | null {
    const reason = task.isStopAsked ? null : this.endReason;
    if (!Object.isNull(reason))
      this.cut.set(Resources.formatClaudeCutTask(task.description ?? task.command, taskId), task);
    return reason;
  }

  private settle(taskId: string): void {
    const started = this.foreground.get(taskId);
    if (Object.isUndefined(started))
      return;
    this.foreground.delete(taskId);
    const toolUseId = started.message.tool_use_id;
    if (Object.isString(toolUseId))
      started.listener.onCommandSettled?.(toolUseId);
  }

  private async startAsync(message: SDKTaskStartedMessage, query: IClaudeQuery, listener: ITurnListener): Promise<void> {
    const command = Object.isUndefined(message.tool_use_id) ? undefined : this.commands.get(message.tool_use_id);
    const shown = command ?? message.description;
    if (String.isNullOrWhitespace(shown) || this.running.has(message.task_id))
      return;
    const stop = (): Promise<void> => query.stopTask(message.task_id);
    const description = String.isNullOrWhitespace(message.description) || message.description === shown ? null : message.description;
    const task = new RunningClaudeTask(shown, description, message.tool_use_id, stop, listener);
    this.running.set(message.task_id, task);
    await listener.onTaskStartedAsync(new TaskStart(message.task_id, shown, () => task.stopAskedAsync(), null, true, description));
  }
}
