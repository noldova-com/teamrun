/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";

import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import { BoundedOutput } from "../../models/bounded-output.js";
import { CommandResult } from "../../models/command-result.js";
import type { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";

export class CommandRunner {
  private readonly starter: IProcessStarter;
  private readonly maximumOutputLength: number;
  private readonly timer: ITimer;

  public constructor(starter: IProcessStarter, maximumOutputLength: number = Resources.maximumOutputLength, timer: ITimer = new NodeTimer()) {
    this.starter = starter;
    this.maximumOutputLength = maximumOutputLength;
    this.timer = timer;
  }

  public get isPaused(): boolean {
    return this.starter.isPaused === true;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.starter.readEnvironmentAsync(own);
  }

  public run(command: ProcessCommand, environment: NodeJS.ProcessEnv, timeoutMilliseconds: number | null, cancel: AbortSignal | null = null,
    directory: string | null = null): Promise<CommandResult> {
    if (!Object.isNull(timeoutMilliseconds))
      ArgumentOutOfRangeException.throwIfNotPositiveInteger(timeoutMilliseconds, Resources.timeoutParameterName);

    return new Promise((resolve, reject) => {
      const delivery = new AbortController();
      const child = this.starter.start(command, environment, directory, delivery.signal);
      child.stdin.end();
      const stdout = new BoundedOutput(this.maximumOutputLength);
      const stderr = new BoundedOutput(this.maximumOutputLength);
      let timedOut = false;
      const ended = new AbortController();
      const stop = (): void => {
        delivery.abort();
        child.kill();
      };
      if (!Object.isNull(timeoutMilliseconds))
        void this.timer.delayAsync(timeoutMilliseconds, ended.signal).then(() => {
          timedOut = true;
          stop();
        }, () => undefined);
      const finish = (): void => {
        ended.abort();
        cancel?.removeEventListener(Resources.abortEvent, stop);
      };
      cancel?.addEventListener(Resources.abortEvent, stop, { once: true });
      if (cancel?.aborted === true)
        stop();
      child.stdout.setEncoding(Resources.utf8Encoding);
      child.stdout.on(Resources.dataEvent, (chunk: string) => stdout.append(chunk));
      child.stderr.setEncoding(Resources.utf8Encoding);
      child.stderr.on(Resources.dataEvent, (chunk: string) => stderr.append(chunk));
      child.on(Resources.errorEvent, (error: Error) => {
        finish();
        if (timedOut)
          resolve(new CommandResult(null, null, stdout.toString(), stderr.toString(), true, stdout.isFull || stderr.isFull));
        else
          reject(error);
      });
      child.on(Resources.closeEvent, (code: number | null, signal: NodeJS.Signals | null) => {
        finish();
        resolve(new CommandResult(code, signal, stdout.toString(), stderr.toString(), timedOut, stdout.isFull || stderr.isFull));
      });
    });
  }
}
