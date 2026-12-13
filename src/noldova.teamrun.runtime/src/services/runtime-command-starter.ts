/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ICommandStarter, IPreparedCommand } from "@noldova/teamrun.core";
import { type IProcessStarter, ProcessCommand } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import { PreparedShellCommand } from "./prepared-shell-command.js";

export class RuntimeCommandStarter implements ICommandStarter {
  private readonly starter: IProcessStarter;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly platform: string;

  public constructor(starter: IProcessStarter, environment: NodeJS.ProcessEnv = process.env, platform: string = process.platform) {
    this.starter = starter;
    this.environment = environment;
    this.platform = platform;
  }

  public refusalOf(command: string): string | null {
    return this.platform === Resources.windowsPlatform && Resources.windowsLineBreaks.test(command) ? Resources.windowsCommandLineBreak : null;
  }

  public async prepareAsync(command: string): Promise<IPreparedCommand> {
    const environment = await this.starter.readEnvironmentAsync(this.environment);
    return new PreparedShellCommand(this.starter, this.shellOf(command, environment), environment);
  }

  private shellOf(command: string, environment: NodeJS.ProcessEnv): ProcessCommand {
    if (this.platform === Resources.windowsPlatform)
      return new ProcessCommand(RuntimeCommandStarter.shellIn(environment, Resources.windowsShellVariable, Resources.windowsShell), [...Resources.windowsShellFlags, Resources.formatWindowsShellCommand(command)], null, true);
    return new ProcessCommand(RuntimeCommandStarter.shellIn(environment, Resources.posixShellVariable, Resources.posixShell), [Resources.posixShellFlag, command]);
  }

  private static shellIn(environment: NodeJS.ProcessEnv, variable: string, usual: string): string {
    const shell = environment[variable] ?? String.empty;
    return String.isNullOrWhitespace(shell) ? usual : shell;
  }
}
