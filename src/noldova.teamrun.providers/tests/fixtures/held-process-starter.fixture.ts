/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PassThrough } from "node:stream";

import type { LeftWork } from "@noldova/teamrun.core";
import { type IProcessStarter, StartedProcess } from "@noldova/teamrun.providers";

export class HeldProcessStarter implements IProcessStarter {
  public readonly started: StartedProcess = new StartedProcess();
  public readonly output: PassThrough = new PassThrough();
  public readonly errors: PassThrough = new PassThrough();

  public start(): StartedProcess {
    queueMicrotask(() => this.started.attach(7, new PassThrough(), this.output, this.errors, () => Promise.resolve()));
    return this.started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }

  public end(code: number, output: string, errors: string, left: LeftWork | null = null): void {
    this.output.write(output);
    this.errors.write(errors);
    this.started.end(code, null, Promise.resolve(left));
  }
}
