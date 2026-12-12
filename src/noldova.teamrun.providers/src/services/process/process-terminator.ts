/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, execFile } from "node:child_process";
import { once } from "node:events";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ProcessTerminator {
  private readonly platform: string;
  private readonly stopGrace: number;

  public constructor(platform: string, stopGrace: number = Resources.processStopGrace) {
    this.platform = platform;
    this.stopGrace = stopGrace;
  }

  public terminate(child: ChildProcess): Promise<void> {
    if (Object.isUndefined(child.pid) || !ProcessTerminator.isRunning(child))
      return Promise.resolve();
    if (this.platform === Resources.windowsPlatform)
      return ProcessTerminator.killTree(child.pid);

    child.kill(Resources.terminateSignal);
    return Promise.resolve();
  }

  public async stopAsync(child: ChildProcess): Promise<void> {
    if (!ProcessTerminator.isRunning(child))
      return;
    const exited = this.exitAsync(child);
    await this.terminate(child).catch(ProcessTerminator.ignore);
    if (await exited)
      return;
    const killed = this.exitAsync(child);
    child.kill(Resources.killSignal);
    await killed;
  }

  private static ignore(): void {
    return;
  }

  private static isRunning(child: ChildProcess): boolean {
    return !Object.isUndefined(child.pid) && Object.isNull(child.exitCode) && Object.isNull(child.signalCode);
  }

  private exitAsync(child: ChildProcess): Promise<boolean> {
    return once(child, Resources.exitEvent, { signal: AbortSignal.timeout(this.stopGrace) }).then(() => true, () => false);
  }

  private static killTree(processId: number): Promise<void> {
    const args = [Resources.taskkillProcessIdArgument, String(processId), Resources.taskkillTreeArgument, Resources.taskkillForceArgument];
    return new Promise(resolve => execFile(Resources.taskkillExecutable, args, { windowsHide: true }, () => resolve()));
  }
}
