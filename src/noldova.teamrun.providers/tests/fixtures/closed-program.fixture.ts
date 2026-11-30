/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class ClosedProgram {
  public readonly processId: number;
  public readonly arguments: readonly string[];
  public readonly code: number | null;
  public readonly signal: string | null;
  public readonly stderr: string;

  public constructor(processId: number, programArguments: readonly string[], code: number | null, signal: string | null, stderr: string) {
    this.processId = processId;
    this.arguments = programArguments;
    this.code = code;
    this.signal = signal;
    this.stderr = stderr;
  }
}
