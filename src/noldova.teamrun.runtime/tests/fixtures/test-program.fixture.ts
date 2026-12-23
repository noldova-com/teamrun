/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

export class TestProgram {
  public static readId(path: string): number {
    return TestProgram.idOf(readFileSync(path, "utf8"));
  }

  public static idOf(text: string | undefined): number {
    return TestProgram.checked(Number(text));
  }

  public static runs(processId: number): boolean {
    TestProgram.checked(processId);
    try {
      return process.kill(processId, 0);
    }
    catch {
      return false;
    }
  }

  public static end(processId: number, signal: NodeJS.Signals = "SIGTERM"): boolean {
    TestProgram.checked(processId);
    try {
      return process.kill(processId, signal);
    }
    catch (error) {
      if (TestProgram.runs(processId))
        throw error;
      return false;
    }
  }

  private static checked(processId: number): number {
    if (!Number.isSafeInteger(processId) || processId <= 1)
      throw new RangeError(`${processId} isn't the id of a program that a test started.`);
    return processId;
  }
}
