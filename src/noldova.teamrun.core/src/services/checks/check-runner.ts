/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { CheckedRun, CheckedRunState } from "@noldova/teamrun.protocol";

import type { ICommandStarter } from "../../interfaces/i-command-starter.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { CheckCommands } from "../../models/check-commands.js";
import { CommandExit } from "../../models/command-exit.js";
import { Resources } from "../../resources.js";
import { CheckCommandReader } from "./check-command.reader.js";
import { FileMarks } from "./file-marks.js";

export class CheckRunner {
  private readonly starter: ICommandStarter | null;
  private readonly timer: ITimer;
  private output: string = String.empty;

  public constructor(starter: ICommandStarter | null, timer: ITimer) {
    this.starter = starter;
    this.timer = timer;
  }

  public async runAsync(folder: string, files: readonly string[], commands: CheckCommands | null, signal: AbortSignal,
    showAsync: (run: CheckedRun) => Promise<void>): Promise<CheckedRun> {
    if (Object.isNull(commands) || Object.isNull(this.starter))
      return CheckRunner.unsaid(Resources.workCheckNothingRun);
    const marks = await FileMarks.readAsync(folder, files, signal);
    const limit = new AbortController();
    const ended = new AbortController();
    this.timer.delayAsync(Resources.workCheckRunLimit, ended.signal).then(() => limit.abort(), () => undefined);
    const run = await this.stepsAsync(this.starter, folder, commands, limit.signal, signal, showAsync).finally(() => ended.abort());
    return run.state === CheckedRunState.Passed && (await FileMarks.changedSinceAsync(folder, marks)).length > 0
      ? CheckRunner.unsaid(Resources.workCheckChangedMeanwhile) : run;
  }

  private async stepsAsync(starter: ICommandStarter, folder: string, commands: CheckCommands, limit: AbortSignal, signal: AbortSignal,
    showAsync: (run: CheckedRun) => Promise<void>): Promise<CheckedRun> {
    const passed: string[] = [];
    for (const [name, command] of commands.steps) {
      await showAsync(new CheckedRun(Resources.formatWorkCheckRunning(name), CheckedRunState.Running, String.empty));
      const exit = await this.commandAsync(starter, folder, commands, command, AbortSignal.any([limit, signal]));
      signal.throwIfAborted();
      if (limit.aborted)
        return this.failed(Resources.formatWorkCheckLimit(name, passed));
      if (Object.isNull(exit))
        return CheckRunner.unsaid(Resources.formatWorkCheckCommandsChanged(passed));
      if (!Object.isNull(exit.error))
        return new CheckedRun(Resources.formatWorkCheckNotStarted(name, passed), CheckedRunState.Failed, exit.error);
      if (exit.code !== 0)
        return this.failed(Resources.formatWorkCheckRunFailed(name, passed));
      passed.push(name);
    }
    return new CheckedRun(Resources.formatWorkCheckPassed(passed), CheckedRunState.Passed, String.empty);
  }

  private async commandAsync(starter: ICommandStarter, folder: string, { key, place }: CheckCommands, command: string, signal: AbortSignal)
    : Promise<CommandExit | null> {
    this.output = String.empty;
    try {
      const prepared = await starter.prepareAsync(command);
      const now = await CheckCommandReader.readAsync(folder);
      if (signal.aborted)
        return new CommandExit(null, null);
      if (now.key !== key)
        return null;
      const running = prepared.start(place, text => {
        this.output = `${this.output}${text}`.slice(-Resources.maximumCheckedOutput);
      }, signal);
      const stopped = Promise.withResolvers<void>();
      const stop = (): void => {
        running.stopAsync().then(stopped.resolve, stopped.reject);
      };
      signal.addEventListener(Resources.abortEvent, stop, { once: true });
      const exit = await running.exited;
      signal.removeEventListener(Resources.abortEvent, stop);
      if (signal.aborted)
        await stopped.promise;
      await (await running.left)?.stopAsync();
      return exit;
    }
    catch (error) {
      return new CommandExit(null, null, error instanceof Error ? error.message : String(error));
    }
  }

  private failed(text: string): CheckedRun {
    return new CheckedRun(text, CheckedRunState.Failed, this.output.trim());
  }

  private static unsaid(text: string): CheckedRun {
    return new CheckedRun(text, CheckedRunState.None, String.empty);
  }
}
