/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChildProcess } from "node:child_process";
import type { EventEmitter } from "node:events";

import "@noldova/context.core";
import { ProgramOutput } from "@noldova/teamrun.core";
import type { StartedProcess } from "@noldova/teamrun.providers";

import { Wait } from "./wait.fixture.js";

export class RealProgram {
  private readonly program: ChildProcess | StartedProcess;
  private errors: string = String.empty;
  private ending: string | null = null;
  private endedWell: boolean = false;

  public constructor(program: ChildProcess | StartedProcess) {
    this.program = program;
    const emitter: EventEmitter = program;
    program.stderr?.on("data", (chunk: Buffer | string) => this.errors += String(chunk));
    emitter.on("error", (error: Error) => {
      if (Object.isUndefined(program.pid))
        this.ending ??= `The program could not start: ${error.message}`;
    });
    emitter.once("exit", (code: number | null, signal: string | null) => void this.endAsync(code, signal));
  }

  public get state(): string {
    return this.ending ?? `The program still runs. ${this.written}`;
  }

  public get hasEnded(): boolean {
    return !Object.isNull(this.ending);
  }

  public get hasFailed(): boolean {
    return this.hasEnded && !this.endedWell;
  }

  private get written(): string {
    return this.errors.length === 0 ? "It wrote no errors." : `Its errors: ${this.errors.trimEnd()}`;
  }

  public hasReached(step: () => boolean, missing: string): boolean {
    if (step())
      return true;
    if (!Object.isNull(this.ending))
      throw new Error(`${missing} ${this.ending}`);
    return false;
  }

  public untilAsync(step: () => boolean, missing: string): Promise<void> {
    return Wait.reachAsync(() => this.hasReached(step, missing), () => `${missing} ${this.state}`);
  }

  public async resultAsync<T>(work: Promise<T>, missing: string, wasStopped: () => boolean): Promise<T> {
    let isSettled = false;
    const settle = (): void => { isSettled = true; };
    void work.then(settle, settle);
    await this.untilAsync(() => isSettled || wasStopped(), missing);
    return work;
  }

  private async endAsync(code: number | null, signal: string | null): Promise<void> {
    for (const stream of [this.program.stdout, this.program.stderr])
      if (stream?.readableFlowing === true)
        await ProgramOutput.readRestAsync(stream);
    this.endedWell = code === 0;
    this.ending ??= `The program ended first, with ${Object.isNull(code) ? `signal ${String(signal)}` : `exit code ${String(code)}`}. ${this.written}`;
  }
}
