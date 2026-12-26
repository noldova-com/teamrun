/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import type { ILog } from "@noldova/teamrun.core";

import type { ILeftGit } from "../../interfaces/i-left-git.js";
import type { CommandResult } from "../../models/command-result.js";
import { GroupMember } from "../../models/group-member.js";
import type { LeftProcess } from "../../models/left-process.js";
import { ProcessCommand } from "../../models/process-command.js";
import { Resources } from "../../resources.js";
import type { CommandRunner } from "./command-runner.js";

export class LeftGit implements ILeftGit {
  private readonly platform: string;
  private readonly runner: CommandRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly timeout: number;
  private readonly log: ILog | null;
  private readonly kill: (processId: number, signal: NodeJS.Signals) => void;

  public constructor(platform: string, runner: CommandRunner, environment: NodeJS.ProcessEnv, timeout: number, log: ILog | null = null,
    kill: (processId: number, signal: NodeJS.Signals) => void = (processId, signal) => { process.kill(processId, signal); }) {
    this.platform = platform;
    this.runner = runner;
    this.environment = environment;
    this.timeout = timeout;
    this.log = log;
    this.kill = kill;
  }

  public async askToStopAsync(left: LeftProcess): Promise<void> {
    if (this.platform === Resources.windowsPlatform || this.runner.isPaused)
      return;
    const rows = await this.listAllAsync() ?? await this.listAllAsync();
    if (Object.isNull(rows)) {
      this.log?.write(Resources.leftGitNotListed);
      return;
    }
    if (rows.some(t => t.processId === left.processId))
      return;
    const members = rows.filter(t => t.group === left.processId && t.start + Resources.psStartTolerance > left.launched);
    if (!members.some(t => t.start <= left.exited))
      return;
    for (const member of members.filter(t => LeftGit.isGit(t)))
      if (await this.isStillAsync(member))
        this.askToStop(member.processId);
  }

  private static isGit(member: GroupMember): boolean {
    return Resources.gitProgramPattern.test(path.posix.basename(member.program));
  }

  private static rowsOf(result: CommandResult | null): readonly GroupMember[] | null {
    return !Object.isNull(result) && result.succeeded && !result.isCut && result.stdout.endsWith(Resources.lineSeparator)
      ? [...result.stdout.matchAll(Resources.processNamePattern)].map(([, id, group, start, program]) =>
        new GroupMember(Number(id), Number(group), Date.parse(String(start)), String(program))) : null;
  }

  private async listAllAsync(): Promise<readonly GroupMember[] | null> {
    return LeftGit.rowsOf(await this.listAsync(Resources.psProcessNameArguments));
  }

  private async isStillAsync(member: GroupMember): Promise<boolean> {
    const result = await this.listAsync([...Resources.psOneProcessNameArguments, String(member.processId)]);
    const rows = LeftGit.rowsOf(result);
    if (Object.isNull(rows) && !LeftGit.hasGone(result))
      this.log?.write(Resources.formatLeftGitNotChecked(String(member.processId)));
    return rows?.some(t => t.processId === member.processId && t.group === member.group
      && Math.abs(t.start - member.start) < Resources.psStartTolerance && LeftGit.isGit(t)) === true;
  }

  private static hasGone(result: CommandResult | null): boolean {
    return result?.exitCode === 1 && !result.timedOut && String.isNullOrWhitespace(result.output);
  }

  private listAsync(args: readonly string[]): Promise<CommandResult | null> {
    return this.runner.run(new ProcessCommand(Resources.psExecutable, args), { ...this.environment, ...Resources.processListEnvironment }, this.timeout)
      .catch(() => null);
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
