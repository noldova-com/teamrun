/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IProcessStarter, ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

export class KeptRunningStarter implements IProcessStarter {
  private readonly inner: IProcessStarter;

  public constructor(inner: IProcessStarter) {
    this.inner = inner;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    const started = this.inner.start(command, environment, directory);
    started.stopAsync = (): Promise<void> => Promise.resolve();
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }
}
