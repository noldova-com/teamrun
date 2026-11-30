/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type IProcessStarter, NodeProcessStarter, ProcessCommand, type ProcessTerminator, type StartedProcess } from "@noldova/teamrun.providers";

export class VerboseMissingStarter implements IProcessStarter {
  private static readonly VERBOSE: string = "--verbose";

  private readonly inner: IProcessStarter;
  private readonly missing: string;

  public constructor(terminator: ProcessTerminator, missing: string) {
    this.inner = new NodeProcessStarter(terminator);
    this.missing = missing;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    return this.inner.start(command.arguments.includes(VerboseMissingStarter.VERBOSE) ? new ProcessCommand(this.missing, []) : command, environment, directory);
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }
}
