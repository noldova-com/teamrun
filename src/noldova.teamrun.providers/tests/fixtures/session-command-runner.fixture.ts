/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CommandResult, CommandRunner, type IPowershellSession, NodeProcessStarter, type ProcessCommand, ProcessTerminator,
  Resources } from "@noldova/teamrun.providers";

export class SessionCommandRunner extends CommandRunner {
  private readonly session: IPowershellSession;
  private readonly then: CommandRunner;

  public constructor(session: IPowershellSession, then: CommandRunner) {
    super(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    this.session = session;
    this.then = then;
  }

  public override async run(command: ProcessCommand, environment: NodeJS.ProcessEnv, timeoutMilliseconds: number | null): Promise<CommandResult> {
    if (command.executable !== Resources.powershellExecutable || Object.isNull(timeoutMilliseconds))
      return this.then.run(command, environment, timeoutMilliseconds);
    return new CommandResult(0, null, await this.session.run(command.arguments.slice(-1).join(""), timeoutMilliseconds), "", false);
  }
}
