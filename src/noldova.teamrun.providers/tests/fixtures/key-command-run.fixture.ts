/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { exec } from "node:child_process";

import "@noldova/context.core";

export class KeyCommandRun {
  public static readonly GIT_BASH: string = "C:\\Program Files\\Git\\bin\\bash.exe";

  public static get posixShell(): string {
    return process.platform === "win32" ? KeyCommandRun.GIT_BASH : "/bin/sh";
  }

  public static runAsync(command: string, shell?: string): Promise<string> {
    return new Promise<string>(resolve => {
      exec(command, { encoding: "utf8", shell }, (error, stdout) => resolve(`${Object.isNull(error) ? 0 : error.code}|${stdout}`));
    });
  }
}
