/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";

export class RunningProcess {
  private static readonly WINDOWS_PLATFORM: string = "win32";
  private static readonly WINDOWS_QUERY: string = "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId)`t$($_.CommandLine)\" }";
  private static readonly OUTPUT_LIMIT: number = 64 * 1024 * 1024;

  public readonly id: number;
  public readonly command: string;

  public constructor(id: number, command: string) {
    this.id = id;
    this.command = command;
  }

  public static readAll(): readonly RunningProcess[] {
    const listed = process.platform === RunningProcess.WINDOWS_PLATFORM
      ? execFileSync("powershell", ["-NoProfile", "-Command", RunningProcess.WINDOWS_QUERY], { encoding: "utf8", maxBuffer: RunningProcess.OUTPUT_LIMIT })
      : execFileSync("ps", ["-ww", "-eo", "pid=,args="], { encoding: "utf8", maxBuffer: RunningProcess.OUTPUT_LIMIT });
    return listed.split(/\r?\n/).map(t => t.trim()).map(t => new RunningProcess(Number.parseInt(t, 10), t));
  }
}
