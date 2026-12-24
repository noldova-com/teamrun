/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PassThrough, type Readable, type Writable } from "node:stream";

import { type LeftProgram, type OwnedProcess, ProcessExit } from "@noldova/desktop.runtime";

export class FakeOwnedProcess implements OwnedProcess {
  public readonly processId: number;
  public readonly program: string;
  public readonly started: Date = new Date();
  public readonly exited: Promise<ProcessExit>;
  public readonly left: Promise<LeftProgram | null>;
  public stops: number = 0;
  private readonly ending: PromiseWithResolvers<ProcessExit> = Promise.withResolvers<ProcessExit>();
  private readonly inputStream: PassThrough = new PassThrough();
  private readonly outputStream: Readable;
  private readonly errorsStream: PassThrough = new PassThrough();
  private ended: boolean = false;

  public constructor(processId: number, program: string, output: Readable, left: LeftProgram | null = null) {
    this.processId = processId;
    this.program = program;
    this.outputStream = output;
    this.exited = this.ending.promise;
    this.left = this.exited.then(() => left);
  }

  public get input(): Writable {
    return this.inputStream;
  }

  public get output(): Readable {
    return this.outputStream;
  }

  public get errors(): Readable {
    return this.errorsStream;
  }

  public get hasExited(): boolean {
    return this.ended;
  }

  public stopAsync(): Promise<ProcessExit> {
    this.stops++;
    const exit = new ProcessExit(null, "SIGTERM");
    this.ended = true;
    this.ending.resolve(exit);
    return Promise.resolve(exit);
  }
}
