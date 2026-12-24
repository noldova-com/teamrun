/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { PassThrough } from "node:stream";

import type { LeftWork } from "@noldova/teamrun.core";
import { type IProcessStarter, NodeProcessStarter, type ProcessCommand, ProcessTerminator, StartedProcess } from "@noldova/teamrun.providers";

import { LocalShell } from "../../src/services/local/local-shell.js";
import { OpenPrograms } from "./open-programs.fixture.js";
import { PlayedCommand } from "./played-command.fixture.js";
import { RealProgram } from "./real-program.fixture.js";
import { Wait } from "./wait.fixture.js";

export class TrackedProcessStarter implements IProcessStarter {
  public readonly started: ProcessCommand[] = [];
  public readonly searches: StartedProcess[] = [];
  public readonly processes: StartedProcess[] = [];
  public readonly directories: (string | null)[] = [];
  public onServerStart: (() => void) | null = null;
  public endsCommands: boolean = false;
  public playsCommands: boolean = false;
  public commandOutput: string = String.empty;
  public commandLeft: LeftWork | null = null;
  public heldOutput: PassThrough | null = null;
  public heldCommands: Promise<void> = Promise.resolve();
  private readonly signals: Map<string, PromiseWithResolvers<void>> = new Map<string, PromiseWithResolvers<void>>();
  private readonly programs: RealProgram[] = [];
  private readonly open: OpenPrograms = new OpenPrograms();
  private readonly inner: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform));

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    if (String(command.arguments.at(-1)).endsWith(LocalShell.moduleSearch))
      return this.searching();
    const isServer = command.executable === process.execPath;
    const started = this.endsCommands && !isServer ? this.ended()
      : this.playsCommands && !isServer ? new PlayedCommand(String(command.arguments.at(-1)).replace(LocalShell.modules, String.empty), t => this.signalOf(t).promise)
        : this.inner.start(command, environment, directory);
    this.open.add(started, command.executable, command.arguments);
    this.started.push(command);
    this.processes.push(started);
    this.programs.push(new RealProgram(started));
    this.directories.push(directory);
    if (isServer)
      this.onServerStart?.();
    return started;
  }

  public untilAsync(index: number, step: () => boolean, missing: string): Promise<void> {
    return Wait.reachAsync(() => this.programs[index]?.hasReached(step, missing) ?? false, () => `${missing} ${this.programs[index]?.state ?? "The program was never started."}`);
  }

  public signal(name: string): void {
    this.signalOf(name).resolve();
  }

  public stoppedAsync(stops: ReadonlyMap<string, Promise<unknown>>): Promise<void> {
    return this.open.stoppedAsync(stops);
  }

  public closedAsync(): Promise<void> {
    return this.open.closedAsync();
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }

  private signalOf(name: string): PromiseWithResolvers<void> {
    const signal = this.signals.get(name) ?? Promise.withResolvers<void>();
    this.signals.set(name, signal);
    return signal;
  }

  private searching(): StartedProcess {
    const search = new StartedProcess();
    this.searches.push(search);
    return search;
  }

  private ended(): StartedProcess {
    const started = new StartedProcess();
    if (!Object.isNull(this.heldOutput))
      started.listen(this.heldOutput, new PassThrough().end());
    void this.heldCommands.then(() => {
      started.stdout.write(this.commandOutput);
      started.end(0, null, Promise.resolve(this.commandLeft));
    });
    return started;
  }
}
