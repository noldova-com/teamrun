/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { IProcessStarter, ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

export class RecordingProcessStarter implements IProcessStarter {
  private readonly inner: IProcessStarter;
  private readonly onStart: (command: ProcessCommand, started: StartedProcess) => void;

  public constructor(inner: IProcessStarter, onStart: (command: ProcessCommand, started: StartedProcess) => void) {
    this.inner = inner;
    this.onStart = onStart;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    const started = this.inner.start(command, environment, directory);
    this.onStart(command, started);
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }
}
