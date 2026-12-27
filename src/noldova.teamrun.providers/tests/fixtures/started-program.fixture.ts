/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { StartedProcess } from "@noldova/teamrun.providers";

export class StartedProgram {
  private readonly process: StartedProcess;

  public readonly processId: number;
  public readonly executable: string;
  public readonly arguments: readonly string[];

  public constructor(processId: number, executable: string, programArguments: readonly string[], process: StartedProcess) {
    this.processId = processId;
    this.executable = executable;
    this.arguments = programArguments;
    this.process = process;
  }

  public get hasExited(): boolean {
    return this.process.hasExited;
  }
}
