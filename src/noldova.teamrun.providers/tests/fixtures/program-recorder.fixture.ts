/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IProcessStarter, type ProcessCommand, Resources, type StartedProcess } from "@noldova/teamrun.providers";

import { ClosedProgram } from "./closed-program.fixture.js";
import { CountWaiter } from "./count-waiter.fixture.js";
import { OpenPrograms } from "./open-programs.fixture.js";
import { RecordingProcessStarter } from "./recording-process-starter.fixture.js";
import { StartedProgram } from "./started-program.fixture.js";

export class ProgramRecorder {
  private static readonly PROCESS_LISTINGS: readonly string[] = [Resources.psExecutable, Resources.powershellExecutable];
  private static readonly STDERR_TAIL: number = 800;

  private readonly ending: CountWaiter = new CountWaiter();
  private readonly open: OpenPrograms = new OpenPrograms();
  private readonly closing: Map<number, PromiseWithResolvers<void>> = new Map();

  public readonly started: StartedProgram[] = [];
  public readonly ended: number[] = [];
  public readonly closed: ClosedProgram[] = [];

  public wrap(inner: IProcessStarter): IProcessStarter {
    return new RecordingProcessStarter(inner, (command, child) => this.record(command, child));
  }

  public endedAt(count: number): Promise<void> {
    return this.ending.reach(count);
  }

  public endOf(processId: number): Promise<void> {
    return this.closingOf(processId).promise;
  }

  public stoppedAsync(stops: ReadonlyMap<string, Promise<unknown>>): Promise<void> {
    return this.open.stoppedAsync(stops);
  }

  public closedAsync(): Promise<void> {
    return this.open.closedAsync();
  }

  private closingOf(processId: number): PromiseWithResolvers<void> {
    const closing = this.closing.get(processId) ?? Promise.withResolvers<void>();
    this.closing.set(processId, closing);
    return closing;
  }

  private record(command: ProcessCommand, child: StartedProcess): void {
    this.open.add(child, command.executable, command.arguments);
    if (ProgramRecorder.PROCESS_LISTINGS.includes(command.executable))
      return;
    child.once("spawn", () => {
      const processId = child.pid;
      if (Object.isUndefined(processId))
        return;
      this.started.push(new StartedProgram(processId, command.executable, command.arguments));
      let stderr = String.empty;
      child.stderr.on("data", (chunk: Buffer | string) => {
        stderr = `${stderr}${String(chunk)}`.slice(-ProgramRecorder.STDERR_TAIL);
      });
      child.once("close", (code: number | null, signal: string | null) => {
        this.closed.push(new ClosedProgram(processId, command.arguments, code, signal, stderr));
        this.ended.push(processId);
        this.ending.add();
        this.closingOf(processId).resolve();
      });
    });
  }
}
