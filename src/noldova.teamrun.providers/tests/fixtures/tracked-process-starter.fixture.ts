/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type IProcessStarter, NodeProcessStarter, type ProcessCommand, ProcessTerminator, type StartedProcess } from "@noldova/teamrun.providers";

export class TrackedProcessStarter implements IProcessStarter {
  public readonly started: ProcessCommand[] = [];
  public readonly processes: StartedProcess[] = [];
  public readonly directories: (string | null)[] = [];
  public onServerStart: (() => void) | null = null;
  private readonly inner: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform));

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    const started = this.inner.start(command, environment, directory);
    this.started.push(command);
    this.processes.push(started);
    this.directories.push(directory);
    if (command.executable === process.execPath)
      this.onServerStart?.();
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }
}
