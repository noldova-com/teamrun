/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable, Writable } from "node:stream";

import "@noldova/context.core";

export class FakeProgram {
  private static readonly STAY_INTERVAL: number = 60_000;

  private readonly output: Writable;
  private readonly errors: Writable;
  private readonly onExit: (code: number) => void;
  private readonly onStay: () => void;
  private exited: boolean = false;

  public readonly hasOwnProcess: boolean;
  public readonly processId: number;
  public readonly arguments: readonly string[];
  public readonly environment: NodeJS.ProcessEnv;
  public readonly directory: string;
  public readonly input: Readable;

  public constructor(hasOwnProcess: boolean, processId: number, args: readonly string[], environment: NodeJS.ProcessEnv, directory: string, input: Readable,
    output: Writable, errors: Writable, onExit: (code: number) => void, onStay: () => void) {
    this.hasOwnProcess = hasOwnProcess;
    this.processId = processId;
    this.arguments = args;
    this.environment = environment;
    this.directory = directory;
    this.input = input;
    this.output = output;
    this.errors = errors;
    this.onExit = onExit;
    this.onStay = onStay;
  }

  public get hasExited(): boolean {
    return this.exited;
  }

  public static ofProcess(): FakeProgram {
    return new FakeProgram(true, process.pid, process.argv.slice(2), process.env, process.cwd(), process.stdin, process.stdout, process.stderr,
      code => process.stderr.write(String.empty, () => process.stdout.write(String.empty, () => process.exit(code))),
      () => setInterval(() => undefined, FakeProgram.STAY_INTERVAL));
  }

  public write(text: string): void {
    if (!this.exited)
      this.output.write(text);
  }

  public writeError(text: string): void {
    if (!this.exited)
      this.errors.write(text);
  }

  public stay(): void {
    this.onStay();
  }

  public exit(code: number): void {
    if (this.markExited())
      this.onExit(code);
  }

  public markExited(): boolean {
    const isFirst = !this.exited;
    this.exited = true;
    return isFirst;
  }
}
