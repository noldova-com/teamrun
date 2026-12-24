/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

import { RealProgram } from "./real-program.fixture.js";

export class RecordedProgram {
  private readonly command: string;
  private readonly program: RealProgram;
  private readonly wasAskedToStop: () => boolean;

  public constructor(command: ProcessCommand, child: StartedProcess, wasAskedToStop: () => boolean) {
    this.command = [command.executable, ...command.arguments].join(" ");
    this.program = new RealProgram(child);
    this.wasAskedToStop = wasAskedToStop;
  }

  public get hasEnded(): boolean {
    return this.program.hasEnded && !this.wasAskedToStop();
  }

  public get hasFailed(): boolean {
    return this.program.hasFailed && !this.wasAskedToStop();
  }

  public get description(): string {
    return `${this.command}: ${this.program.state}`;
  }
}
