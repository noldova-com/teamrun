/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";

import type { ILeftGit } from "../../interfaces/i-left-git.js";
import type { LeftProcess } from "../../models/left-process.js";
import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import type { CommandRunner } from "./command-runner.js";

export class LeftGit implements ILeftGit {
  private readonly platform: string;
  private readonly runner: CommandRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly timeout: number;
  private readonly kill: (processId: number, signal: NodeJS.Signals) => void;

  public constructor(platform: string, runner: CommandRunner, environment: NodeJS.ProcessEnv, timeout: number,
    kill: (processId: number, signal: NodeJS.Signals) => void = (processId, signal) => { process.kill(processId, signal); }) {
    this.platform = platform;
    this.runner = runner;
    this.environment = environment;
    this.timeout = timeout;
    this.kill = kill;
  }

  public async askToStopAsync(left: LeftProcess): Promise<void> {
    if (this.platform === Resources.windowsPlatform)
      return;
    const rows = [...(await this.listAsync()).matchAll(Resources.processNamePattern)];
    if (rows.some(t => Number(t[1]) === left.processId))
      return;
    const members = rows.filter(t => Number(t[2]) === left.processId && Date.parse(String(t[3])) + Resources.psStartTolerance > left.launched);
    if (!members.some(t => Date.parse(String(t[3])) <= left.exited))
      return;
    for (const member of members)
      if (Resources.gitProgramPattern.test(path.posix.basename(String(member[4]))))
        this.askToStop(Number(member[1]));
  }

  private listAsync(): Promise<string> {
    return this.runner.run(new ProcessCommand(Resources.psExecutable, Resources.psProcessNameArguments),
      { ...this.environment, ...Resources.processListEnvironment }, this.timeout).then(t => t.stdout, () => String.empty);
  }

  private askToStop(processId: number): void {
    try {
      this.kill(processId, Resources.terminateSignal);
    }
    catch {
      return;
    }
  }
}
