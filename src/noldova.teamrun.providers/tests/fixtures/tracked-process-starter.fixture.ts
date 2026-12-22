/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type IProcessStarter, NodeProcessStarter, type ProcessCommand, ProcessTerminator, StartedProcess } from "@noldova/teamrun.providers";

import { OpenPrograms } from "./open-programs.fixture.js";

export class TrackedProcessStarter implements IProcessStarter {
  public readonly started: ProcessCommand[] = [];
  public readonly processes: StartedProcess[] = [];
  public readonly directories: (string | null)[] = [];
  public onServerStart: (() => void) | null = null;
  public endsCommands: boolean = false;
  private readonly open: OpenPrograms = new OpenPrograms();
  private readonly inner: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform));

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    const started = this.endsCommands && command.executable !== process.execPath
      ? TrackedProcessStarter.ended()
      : this.inner.start(command, environment, directory);
    this.open.add(started);
    this.started.push(command);
    this.processes.push(started);
    this.directories.push(directory);
    if (command.executable === process.execPath)
      this.onServerStart?.();
    return started;
  }

  public closedAsync(): Promise<void> {
    return this.open.closedAsync();
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }

  private static ended(): StartedProcess {
    const started = new StartedProcess();
    queueMicrotask(() => started.end(0, null));
    return started;
  }
}
