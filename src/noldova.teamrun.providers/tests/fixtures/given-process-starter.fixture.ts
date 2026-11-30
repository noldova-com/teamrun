/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { IProcessStarter, StartedProcess } from "@noldova/teamrun.providers";

export class GivenProcessStarter implements IProcessStarter {
  private readonly started: StartedProcess;

  public constructor(started: StartedProcess) {
    this.started = started;
  }

  public start(): StartedProcess {
    return this.started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }
}
