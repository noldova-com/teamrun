/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import "@noldova/context.core";

import type { IComputerZone } from "../../interfaces/i-computer-zone.js";
import type { ILog } from "../../interfaces/i-log.js";
import { Resources } from "../../resources.js";

export class ComputerZone implements IComputerZone {
  private readonly log: ILog | null;
  private readonly program: string;
  private readonly environment: NodeJS.ProcessEnv;
  private last: string = Intl.DateTimeFormat().resolvedOptions().timeZone;

  public constructor(log: ILog | null = null, program: string = process.execPath, environment: NodeJS.ProcessEnv = process.env) {
    this.log = log;
    this.program = program;
    this.environment = environment;
  }

  public async readAsync(): Promise<string> {
    try {
      const { stdout } = await promisify(execFile)(this.program, [Resources.printArgument, Resources.zoneScript], {
        env: { ...this.environment, [Resources.electronRunAsNodeVariable]: Resources.enabledValue }, timeout: Resources.zoneTimeout, windowsHide: true,
        encoding: Resources.utf8Encoding
      });
      this.last = Intl.DateTimeFormat(undefined, { timeZone: stdout.trim() }).resolvedOptions().timeZone;
    }
    catch (error) {
      this.log?.write(Resources.formatZoneNotRead(Resources.formatFailureKind(error)));
    }
    return this.last;
  }
}
