/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class StartedProgram {
  public readonly processId: number;
  public readonly executable: string;
  public readonly arguments: readonly string[];

  public constructor(processId: number, executable: string, programArguments: readonly string[]) {
    this.processId = processId;
    this.executable = executable;
    this.arguments = programArguments;
  }
}
