/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

import "@noldova/context.core";

export class SessionProcessCalls {
  public static read(file: string): string[][] {
    return readFileSync(file, "utf8").trim().split("\n").map(t => t.split(" "));
  }

  public static processOf(file: string, index: number): string {
    const processId = SessionProcessCalls.read(file)[index]?.[2];
    if (Object.isUndefined(processId))
      throw new Error(`Session call ${index} named no process.`);
    return processId;
  }
}
