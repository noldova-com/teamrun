/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync } from "node:fs";
import { PassThrough } from "node:stream";

import "@noldova/context.core";

import { type IProcessStarter, type ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

import { FakeProgram } from "./fake-program.fixture.js";

export class InProcessStarter implements IProcessStarter {
  private static lastProcessId: number = 0;

  private readonly path: string;
  private readonly run: (program: FakeProgram) => void;

  public constructor(path: string, run: (program: FakeProgram) => void) {
    this.path = path;
    this.run = run;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    if (command.arguments[0] !== this.path)
      throw new Error(`Only ${this.path} runs inside the tests' process, not ${[command.executable, ...command.arguments].join(" ")}.`);
    const started = new StartedProcess();
    const input = new PassThrough();
    const output = new PassThrough();
    const errors = new PassThrough();
    const end = (code: number | null, signal: NodeJS.Signals | null): void => {
      output.end();
      errors.end();
      setImmediate(() => started.end(code, signal));
    };
    const program = new FakeProgram(false, ++InProcessStarter.lastProcessId, command.arguments.slice(1), { ...environment }, realpathSync(directory ?? process.cwd()),
      input, output, errors, code => end(code, null), () => undefined);
    setImmediate(() => {
      started.attach(program.processId, input, output, errors, () => {
        if (program.markExited())
          end(null, "SIGTERM");
        return Promise.resolve();
      });
      if (!program.hasExited)
        this.run(program);
    });
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }
}
