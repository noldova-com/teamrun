/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, execFile } from "node:child_process";

import "@noldova/context.core";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { Resources } from "../../resources.js";

export class ProcessTerminator {
  private readonly platform: string;
  private readonly stopGrace: number;
  private readonly timer: ITimer;

  public constructor(platform: string, stopGrace: number = Resources.processStopGrace, timer: ITimer = new NodeTimer()) {
    this.platform = platform;
    this.stopGrace = stopGrace;
    this.timer = timer;
  }

  public terminate(child: ChildProcess): Promise<void> {
    if (Object.isUndefined(child.pid) || !ProcessTerminator.isRunning(child))
      return Promise.resolve();
    if (this.platform === Resources.windowsPlatform)
      return this.killTree(child.pid);

    child.kill(Resources.terminateSignal);
    return Promise.resolve();
  }

  public async stopAsync(child: ChildProcess): Promise<void> {
    if (!ProcessTerminator.isRunning(child))
      return;
    const exited = Promise.withResolvers<void>();
    const end = (): void => exited.resolve();
    child.once(Resources.exitEvent, end);
    child.on(Resources.errorEvent, ProcessTerminator.ignore);
    try {
      await this.terminate(child).catch(ProcessTerminator.ignore);
      if (await this.exitsAsync(exited.promise))
        return;
      child.kill(Resources.killSignal);
      if (!await this.exitsAsync(exited.promise))
        throw new InvalidOperationException(Resources.formatProcessOutlivedKill(Number(child.pid), this.stopGrace));
    }
    finally {
      child.off(Resources.exitEvent, end);
      child.off(Resources.errorEvent, ProcessTerminator.ignore);
    }
  }

  private static ignore(): void {
    return;
  }

  private static isRunning(child: ChildProcess): boolean {
    return !Object.isUndefined(child.pid) && Object.isNull(child.exitCode) && Object.isNull(child.signalCode);
  }

  private async exitsAsync(exited: Promise<void>): Promise<boolean> {
    const waited = new AbortController();
    try {
      return await Promise.race([exited.then(() => true), this.timer.delayAsync(this.stopGrace, waited.signal).then(() => false)]);
    }
    finally {
      waited.abort();
    }
  }

  private killTree(processId: number): Promise<void> {
    const args = [Resources.taskkillProcessIdArgument, String(processId), Resources.taskkillTreeArgument, Resources.taskkillForceArgument];
    return new Promise(resolve => execFile(Resources.taskkillExecutable, args, { windowsHide: true, timeout: this.stopGrace }, () => resolve()));
  }
}
