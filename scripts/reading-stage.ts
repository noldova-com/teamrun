/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { Writable } from "node:stream";

import { ProcessRunner } from "./processes/process-runner.ts";
import { Test } from "./test.ts";

export class ReadingStage {
  public static readonly USAGE: string = "Usage: node scripts/reading-stage.ts <results file>\n";
  public static readonly USAGE_EXIT_CODE: number = 2;

  private readonly test: Test;
  private readonly output: Writable;

  public constructor(test: Test, output: Writable) {
    this.test = test;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const [results] = args;
    if (Object.isUndefined(results)) {
      this.output.write(ReadingStage.USAGE);
      return ReadingStage.USAGE_EXIT_CODE;
    }
    return await this.test.runReadingStageAsync(results);
  }
}

if (import.meta.main) {
  const test = new Test(process.cwd(), new ProcessRunner(), process.stdout, process.env);
  process.exitCode = await new ReadingStage(test, process.stdout).runAsync(process.argv.slice(2));
}
