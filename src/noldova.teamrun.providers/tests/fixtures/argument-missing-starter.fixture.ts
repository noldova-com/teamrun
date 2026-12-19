/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type IProcessStarter, NodeProcessStarter, ProcessCommand, type ProcessTerminator, type StartedProcess } from "@noldova/teamrun.providers";

export class ArgumentMissingStarter implements IProcessStarter {
  private readonly inner: IProcessStarter;
  private readonly argument: string;
  private readonly missing: string;

  public constructor(terminator: ProcessTerminator, argument: string, missing: string) {
    this.inner = new NodeProcessStarter(terminator);
    this.argument = argument;
    this.missing = missing;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    return this.inner.start(command.arguments.includes(this.argument) ? new ProcessCommand(this.missing, []) : command, environment, directory);
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }
}
