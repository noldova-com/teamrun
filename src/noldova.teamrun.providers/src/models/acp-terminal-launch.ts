/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class AcpTerminalLaunch {
  public readonly executable: string;
  public readonly args: readonly string[];
  public readonly directory: string;
  public readonly folder: string;
  public readonly variables: Readonly<Record<string, string>>;
  public readonly limit: number;

  public constructor(executable: string, args: readonly string[], directory: string, folder: string, variables: Readonly<Record<string, string>>,
    limit: number) {
    this.executable = executable;
    this.args = [...args];
    this.directory = directory;
    this.folder = folder;
    this.variables = { ...variables };
    this.limit = limit;
  }

  public get commandLine(): string {
    return [this.executable, ...this.args].map(t => AcpTerminalLaunch.shown(t)).join(Resources.acpTerminalCommandSeparator);
  }

  public get isPlain(): boolean {
    return [this.executable, ...this.args].every(t => Resources.acpTerminalPlainArgument.test(t));
  }

  public get assignments(): readonly string[] {
    return Object.entries(this.variables).map(([name, value]) => Resources.formatAcpTerminalVariable(name, value));
  }

  private static shown(argument: string): string {
    return Resources.acpTerminalBareArgument.test(argument) ? argument : Resources.formatAcpTerminalQuoted(argument);
  }
}
