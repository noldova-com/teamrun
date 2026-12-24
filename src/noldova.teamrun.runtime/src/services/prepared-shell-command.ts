/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CommandExit, type IPreparedCommand, type IRunningCommand } from "@noldova/teamrun.core";
import type { IProcessStarter, ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

import { SpawnCancel } from "../models/spawn-cancel.js";
import { Resources } from "../resources.js";

export class PreparedShellCommand implements IPreparedCommand {
  private readonly starter: IProcessStarter;
  private readonly shell: ProcessCommand;
  private readonly environment: NodeJS.ProcessEnv;

  public constructor(starter: IProcessStarter, shell: ProcessCommand, environment: NodeJS.ProcessEnv) {
    this.starter = starter;
    this.shell = shell;
    this.environment = environment;
  }

  public start(directory: string, output: (text: string) => void, signal: AbortSignal): IRunningCommand {
    const cancel = new SpawnCancel(signal);
    const started = this.starter.start(this.shell, this.environment, directory, cancel.signal, directory);
    started.once(Resources.spawnEvent, () => cancel.release());
    started.once(Resources.errorEvent, () => cancel.release());
    return { exited: PreparedShellCommand.follow(started, output), left: started.left, stopAsync: () => started.stopAsync() };
  }

  private static follow(started: StartedProcess, output: (text: string) => void): Promise<CommandExit> {
    for (const stream of [started.stdout, started.stderr]) {
      stream.setEncoding(Resources.utf8Encoding);
      stream.on(Resources.dataEvent, (text: string) => output(text));
    }
    return new Promise<CommandExit>(resolve => {
      started.once(Resources.closeEvent, (code: number | null, signal: string | null) => resolve(new CommandExit(code, signal)));
      started.once(Resources.errorEvent, (error: Error) => resolve(new CommandExit(null, null, error.message)));
    });
  }
}
