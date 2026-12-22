/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import "@noldova/context.core";
import { type ITurnListener, TaskEnd, TaskStart } from "@noldova/teamrun.core";
import { BackgroundTaskStatus } from "@noldova/teamrun.protocol";

import { LeftProcess } from "../../models/left-process.js";
import { LocalToolResult } from "../../models/local-tool-result.js";
import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import { Deadline } from "../deadline.js";
import type { StartedProcess } from "../process/started-process.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";

export class LocalCommand {
  public readonly taskId: string = randomUUID();
  public readonly text: string;
  public readonly listener: ITurnListener;
  public readonly ended: Promise<void>;
  private readonly sources: LocalSources;
  private readonly child: StartedProcess;
  private readonly launched: number = Date.now();
  private readonly settled: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private readonly startedAt: number = performance.now();
  private output: string = String.empty;
  private unread: string = String.empty;
  private given: string = String.empty;
  private spawnedBy: number | null = null;
  private exitedAt: number | null = null;
  private code: number | null = null;
  private failure: string | null = null;
  private isFollowed: boolean = false;
  private isDone: boolean = false;
  private stopping: Promise<void> | null = null;

  public constructor(text: string, sources: LocalSources, environment: NodeJS.ProcessEnv, folder: string, listener: ITurnListener) {
    this.text = text;
    this.sources = sources;
    this.listener = listener;
    const shell = sources.platform === LocalResources.windowsPlatform
      ? new ProcessCommand(Resources.powershellExecutable, ["-NoProfile", "-NonInteractive", "-Command", text])
      : new ProcessCommand(LocalResources.posixShell, ["-c", text]);
    this.child = sources.starter.start(shell.inOwnGroup(), environment, folder);
    this.child.stdin.end();
    for (const stream of [this.child.stdout, this.child.stderr]) {
      stream.setEncoding("utf8");
      stream.on(Resources.dataEvent, (chunk: string) => this.add(chunk));
    }
    this.ended = this.settled.promise;
    this.child.once(Resources.spawnEvent, () => {
      this.spawnedBy = Date.now();
    });
    this.child.once(Resources.exitEvent, () => {
      this.exitedAt = Date.now();
    });
    this.child.once(Resources.errorEvent, (error: Error) => this.end(null, error.message));
    this.child.once(Resources.closeEvent, (code: number | null) => this.end(code, null));
  }

  public get hasEnded(): boolean {
    return this.isDone;
  }

  public get isStopped(): boolean {
    return !Object.isNull(this.stopping);
  }

  public get exit(): LeftProcess | null {
    const processId = this.child.pid;
    return this.isStopped || Object.isUndefined(processId) || Object.isNull(this.exitedAt) ? null
      : new LeftProcess(processId, this.launched, this.exitedAt);
  }

  public get result(): LocalToolResult {
    return Object.isNull(this.failure) ? new LocalToolResult(`${this.output.trimEnd()}\n${this.state}`.trimStart(), this.code !== 0)
      : LocalToolResult.failed(this.failure);
  }

  public get state(): string {
    if (!this.isDone)
      return LocalResources.formatStillRunning(Math.round((performance.now() - this.startedAt) / 1000));
    if (this.isStopped)
      return LocalResources.commandStopped;
    return Object.isNull(this.failure) ? `[exit code ${String(this.code)}]` : this.failure;
  }

  public async followAsync(): Promise<void> {
    await this.listener.onTaskStartedAsync(new TaskStart(this.taskId, this.text, this.stopAsync.bind(this)));
    this.isFollowed = true;
    if (this.output.length > 0)
      this.listener.onTaskOutput(this.taskId, this.output);
  }

  public async reportEndAsync(): Promise<void> {
    const status = this.isStopped ? BackgroundTaskStatus.Stopped : this.code === 0 ? BackgroundTaskStatus.Completed : BackgroundTaskStatus.Failed;
    await this.listener.onTaskEndedAsync(new TaskEnd(this.taskId, status, this.code));
  }

  public endNote(length: number): string {
    const output = length > 0 ? this.unread.slice(-Math.min(length, LocalResources.endOutput)).trimEnd() : String.empty;
    return `${output}\n${this.state}`.trimStart();
  }

  public takeUnread(): string {
    const text = `${this.unread.trimEnd()}\n${this.state}`.trimStart();
    this.given = (this.given + this.unread).slice(-LocalResources.maxCommandOutput);
    this.unread = String.empty;
    return text;
  }

  public noteSaved(): void {
    this.given = String.empty;
  }

  public takeBack(): void {
    this.unread = (this.given + this.unread).slice(-LocalResources.maxCommandOutput);
    this.given = String.empty;
  }

  public stopAsync(): Promise<void> {
    if (this.isDone)
      return Promise.resolve();
    this.stopping ??= this.endTreeAsync();
    return this.stopping;
  }

  private async endTreeAsync(): Promise<void> {
    const processId = this.child.pid;
    if (!Object.isUndefined(processId)) {
      if (Object.isNull(this.exitedAt) && !Object.isNull(this.spawnedBy))
        await this.sources.tree.endOwnTree(processId, this.spawnedBy);
      await this.sources.tree.endLeftovers(processId, this.launched, this.exitedAt ?? Date.now());
    }
    this.child.kill();
    const passed = Promise.withResolvers<void>();
    const deadline = new Deadline(this.sources.timer, LocalResources.stopWait, passed.resolve);
    deadline.start();
    await Promise.race([this.ended, passed.promise]);
    deadline.end();
    this.end(null, null);
  }

  private add(chunk: string): void {
    this.output = (this.output + chunk).slice(-LocalResources.maxCommandOutput);
    this.unread = (this.unread + chunk).slice(-LocalResources.maxCommandOutput);
    if (this.isFollowed)
      this.listener.onTaskOutput(this.taskId, chunk);
  }

  private end(code: number | null, failure: string | null): void {
    if (this.isDone)
      return;
    this.isDone = true;
    this.code = code;
    this.failure = failure;
    this.settled.resolve();
  }
}
