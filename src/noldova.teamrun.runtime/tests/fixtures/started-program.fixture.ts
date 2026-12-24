/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { OwnedProcess } from "@noldova/desktop.runtime";
import { ProgramOutput } from "@noldova/teamrun.core";

export class StartedProgram {
  private readonly program: OwnedProcess;
  private errors: string = String.empty;
  private ending: string | null = null;

  public constructor(program: OwnedProcess) {
    this.program = program;
    program.errors.on("data", (chunk: Buffer | string) => this.errors += String(chunk));
    void program.exited.then(async t => {
      await ProgramOutput.readRestAsync(program.errors);
      this.ending = `The program ended with ${JSON.stringify(t)}.`;
    });
  }

  public get hasEnded(): boolean {
    return !Object.isNull(this.ending);
  }

  public get state(): string {
    return `${this.ending ?? `The program ${this.program.processId} still runs.`} Its errors: ${this.errors.trimEnd()}`;
  }
}
