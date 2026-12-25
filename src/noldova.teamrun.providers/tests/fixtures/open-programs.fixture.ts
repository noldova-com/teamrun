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
import { StartedProcess } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { Wait } from "./wait.fixture.js";

export class OpenPrograms {
  private static readonly LIMIT: number = 15_000;
  private static readonly OUTPUT_LIMIT: number = 200;
  private static readonly LIMIT_AFTER_STOPS_TIMED_OUT: number = 1_000;

  private readonly closings: Map<Promise<void>, () => string> = new Map();
  private readonly limit: number;
  private closingLimit: number;

  public constructor(limit: number = OpenPrograms.LIMIT) {
    this.limit = limit;
    this.closingLimit = limit;
  }

  public add(program: ChildProcess | StartedProcess, executable: string, programArguments: readonly string[], tellsOutput: boolean = false): () => boolean {
    const emitter: EventEmitter = program;
    const closing = new Promise<void>(resolve => {
      emitter.once("close", () => resolve());
    });
    const wasAskedToStop = OpenPrograms.watchStops(program);
    const written = tellsOutput ? OpenPrograms.watchOutput(program) : (): string => String.empty;
    this.closings.set(closing, () => `${[executable, ...programArguments].join(" ")} (${OpenPrograms.stateOf(program, wasAskedToStop())}${written()})`);
    void closing.then(() => this.closings.delete(closing));
    return wasAskedToStop;
  }

  public async stoppedAsync(stops: ReadonlyMap<string, Promise<unknown>>): Promise<void> {
    const failures: unknown[] = [];
    const running = new Set(stops.keys());
    const followed = [...stops].map(([name, stop]) => stop
      .catch((error: unknown) => failures.push(new Error(`The stop of ${name} failed: ${String(error)}`, { cause: error })))
      .then(() => running.delete(name)));
    try {
      await Wait.within(Promise.all(followed), this.limit, () => {
        this.closingLimit = Math.min(this.limit, OpenPrograms.LIMIT_AFTER_STOPS_TIMED_OUT);
        return `The stop of ${[...running].join(", ")} didn't end within ${this.limit} ms; open programs: ${this.describeAll()}`;
      });
    }
    catch (error) {
      failures.push(error);
    }
    CleanUp.report([...failures]);
  }

  public closedAsync(): Promise<void> {
    const limit = this.closingLimit;
    return Wait.within(this.allClosedAsync(), limit, () => `The clean-up waited ${limit} ms for programs to close: ${this.describeAll()}`);
  }

  private async allClosedAsync(): Promise<void> {
    while (this.closings.size > 0)
      await Promise.all(this.closings.keys());
  }

  private describeAll(): string {
    return this.closings.size === 0 ? "none" : [...this.closings.values()].map(t => t()).join("; ");
  }

  private static watchOutput(program: ChildProcess | StartedProcess): () => string {
    const added = performance.now();
    let output = String.empty;
    program.stdout?.on("data", (chunk: Buffer | string) => {
      output = `${output}${String(chunk)}`.slice(0, OpenPrograms.OUTPUT_LIMIT);
    });
    return () => `, open for ${Math.round(performance.now() - added)} ms, wrote ${output.length === 0 ? "nothing" : JSON.stringify(output)}`;
  }

  private static watchStops(program: ChildProcess | StartedProcess): () => boolean {
    if (!(program instanceof StartedProcess))
      return () => program.killed;
    let wasAsked = false;
    const stopAsync = program.stopAsync.bind(program);
    program.stopAsync = () => {
      wasAsked = true;
      return stopAsync();
    };
    return () => wasAsked;
  }

  private static stateOf(program: ChildProcess | StartedProcess, wasAskedToStop: boolean): string {
    const ending = program.exitCode ?? program.signalCode;
    const asked = wasAskedToStop ? "asked to stop" : "not asked to stop";
    if (Object.isUndefined(program.pid))
      return `no process number, ${asked}`;
    if (!Object.isNull(ending))
      return `process ${program.pid} ended with ${ending}, its output is still open`;
    if (!OpenPrograms.isRunning(program.pid))
      return `process ${program.pid} ended, its output is still open`;
    return wasAskedToStop ? `process ${program.pid} was asked to stop and hasn't ended` : `process ${program.pid} is still running, not asked to stop`;
  }

  private static isRunning(processId: number): boolean {
    try {
      process.kill(processId, 0);
      return true;
    }
    catch {
      return false;
    }
  }
}
