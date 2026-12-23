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
import type { StartedProcess } from "@noldova/teamrun.providers";

import { Wait } from "./wait.fixture.js";

export class OpenPrograms {
  private static readonly LIMIT: number = 15_000;

  private readonly closings: Map<Promise<void>, () => string> = new Map();
  private readonly limit: number;

  public constructor(limit: number = OpenPrograms.LIMIT) {
    this.limit = limit;
  }

  public add(program: ChildProcess | StartedProcess, executable: string, programArguments: readonly string[]): void {
    const emitter: EventEmitter = program;
    const closing = new Promise<void>(resolve => {
      emitter.once("close", () => resolve());
    });
    this.closings.set(closing, () => OpenPrograms.describe(program, executable, programArguments));
    void closing.then(() => this.closings.delete(closing));
  }

  public stoppedAsync<T>(stops: Promise<T>): Promise<T> {
    return Wait.within(stops, this.limit, () => `The clean-up's stops didn't end within ${this.limit} ms; open programs: ${this.describeAll()}`);
  }

  public closedAsync(): Promise<void> {
    return Wait.within(this.allClosedAsync(), this.limit, () => `The clean-up waited ${this.limit} ms for programs to close: ${this.describeAll()}`);
  }

  private async allClosedAsync(): Promise<void> {
    while (this.closings.size > 0)
      await Promise.all(this.closings.keys());
  }

  private describeAll(): string {
    return this.closings.size === 0 ? "none" : [...this.closings.values()].map(t => t()).join("; ");
  }

  private static describe(program: ChildProcess | StartedProcess, executable: string, programArguments: readonly string[]): string {
    const hasEnded = !Object.isNull(program.exitCode) || !Object.isNull(program.signalCode);
    const state = Object.isUndefined(program.pid) ? "never started"
      : hasEnded ? `ended with ${program.exitCode ?? program.signalCode}, its output still open`
        : program.killed ? "still running after its stop" : "still running, never stopped";
    return `${[executable, ...programArguments].join(" ")} (process ${program.pid}, ${state})`;
  }
}
