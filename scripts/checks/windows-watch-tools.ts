/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile, spawn } from "node:child_process";
import path from "node:path";

import "@noldova/context.core";

import type { IWatchTools } from "./interfaces/i-watch-tools.ts";
import type { IWatchedShell } from "./interfaces/i-watched-shell.ts";
import { ToolReading } from "./tool-reading.ts";
import { WatchEnvironment } from "./watch-environment.ts";
import { WatchedShell } from "./watched-shell.ts";

export class WindowsWatchTools implements IWatchTools {
  private static readonly SHELL: readonly string[] = ["WindowsPowerShell", "v1.0", "powershell.exe"];
  private static readonly SHELL_ARGUMENTS: readonly string[] = ["-NoProfile", "-NonInteractive", "-Command", "[Console]::Out.WriteLine('ready')"];
  private static readonly DEBUGGER: string = "C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe";
  private static readonly DEBUGGER_COMMANDS: string = "~*kn 30;lmt;.loadby sos clr;~*e !clrstack;q";
  private static readonly COUNTERS: readonly string[] = ["\\Process(*)\\% Processor Time", "\\Process(*)\\IO Data Bytes/sec"];
  private static readonly SHELL_COUNTERS: readonly string[] = ["\\Process(*)\\ID Process", "\\Process(*)\\Elapsed Time", "\\Process(*)\\% Processor Time"];
  private static readonly DEFENDER_LOG: string = "Microsoft-Windows-Windows Defender/Operational";
  private static readonly SCANS: string = "/q:*[System[(EventID=1000 or EventID=1001 or EventID=1002)]]";
  private static readonly LIMIT_MILLISECONDS: number = 60_000;
  private static readonly OUTPUT_LIMIT: number = 64 * 1024 * 1024;

  private readonly system: string;
  private readonly environment: NodeJS.ProcessEnv;

  public constructor(environment: NodeJS.ProcessEnv) {
    this.system = path.join(environment["SystemRoot"] ?? "C:\\Windows", "System32");
    this.environment = WatchEnvironment.of(environment);
  }

  public startShell(): IWatchedShell {
    const child = spawn(path.join(this.system, ...WindowsWatchTools.SHELL), [...WindowsWatchTools.SHELL_ARGUMENTS], { env: this.environment, stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const readyAsync = new Promise<boolean>(resolve => {
      child.stdout.once("data", () => resolve(true));
      child.once("error", () => resolve(false));
      child.once("close", () => resolve(false));
    });
    return new WatchedShell(child.pid, readyAsync, () => void child.kill());
  }

  public readStacksAsync(pid: number, signal: AbortSignal): Promise<ToolReading> {
    return this.readAsync(WindowsWatchTools.DEBUGGER, ["-pvr", "-p", String(pid), "-sins", "-y", this.system, "-c", WindowsWatchTools.DEBUGGER_COMMANDS], signal);
  }

  public readLoadAsync(signal: AbortSignal): Promise<ToolReading> {
    return this.readCountersAsync(WindowsWatchTools.COUNTERS, signal);
  }

  public readShellsAsync(signal: AbortSignal): Promise<ToolReading> {
    return this.readCountersAsync(WindowsWatchTools.SHELL_COUNTERS, signal);
  }

  public readScansAsync(signal: AbortSignal): Promise<ToolReading> {
    return this.readAsync(path.join(this.system, "wevtutil.exe"), ["qe", WindowsWatchTools.DEFENDER_LOG, WindowsWatchTools.SCANS, "/c:1", "/rd:true", "/f:text"], signal);
  }

  private readCountersAsync(counters: readonly string[], signal: AbortSignal): Promise<ToolReading> {
    return this.readAsync(path.join(this.system, "typeperf.exe"), [...counters, "-sc", "1", "-si", "1"], signal);
  }

  private readAsync(file: string, commandArguments: readonly string[], signal: AbortSignal): Promise<ToolReading> {
    const timeout = AbortSignal.timeout(WindowsWatchTools.LIMIT_MILLISECONDS);
    const limit = AbortSignal.any([signal, timeout]);
    return new Promise(resolve => {
      let text = "";
      const end = (isRead: boolean): void => resolve(new ToolReading(text, isRead, timeout.aborted && !signal.aborted, signal.aborted && !isRead));
      const child = execFile(file, [...commandArguments], { env: this.environment, maxBuffer: WindowsWatchTools.OUTPUT_LIMIT, signal: limit, windowsHide: true },
        error => end(Object.isNull(error)));
      child.stdout?.on("data", (chunk: string) => text += chunk);
      limit.addEventListener("abort", () => end(false), { once: true });
    });
  }
}
