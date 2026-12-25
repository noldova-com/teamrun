/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChildProcessByStdio } from "node:child_process";
import { spawn } from "node:child_process";
import type { Readable, Writable } from "node:stream";

import "@noldova/context.core";

import type { IShellListing } from "./interfaces/i-shell-listing.ts";
import { ToolReading } from "./tool-reading.ts";

export class WindowsShellListing implements IShellListing {
  private static readonly LIMIT_MILLISECONDS: number = 10_000;
  private static readonly END: RegExp = /^end\r?\n/mu;
  private static readonly SCRIPT: string = "$shells = [wmisearcher]\"select ProcessId, Name, CreationDate, KernelModeTime, UserModeTime, CommandLine from Win32_Process where Name = 'powershell.exe' or Name = 'pwsh.exe'\"; "
    + "while ($null -ne [Console]::In.ReadLine()) { foreach ($shell in $shells.Get()) { try { "
    + "$age = [long]([datetime]::Now - [Management.ManagementDateTimeConverter]::ToDateTime($shell.CreationDate)).TotalMilliseconds; "
    + "$processor = [long](($shell.KernelModeTime + $shell.UserModeTime) / 10000); "
    + "$kind = if (([string]$shell.CommandLine).TrimEnd().EndsWith('-Command -')) { 'session' } else { 'command' }; "
    + "[Console]::Out.WriteLine(('{0} {1} {2} {3} {4}' -f $shell.ProcessId, $age, $processor, $kind, $shell.Name)) } catch { } }; [Console]::Out.WriteLine('end') }";

  public readonly pid: number | undefined;
  private readonly child: ChildProcessByStdio<Writable, Readable, null>;
  private readonly limit: number;
  private readonly closed: Promise<void>;
  private text: string = "";

  public constructor(child: ChildProcessByStdio<Writable, Readable, null>, limit: number = WindowsShellListing.LIMIT_MILLISECONDS) {
    this.child = child;
    this.limit = limit;
    this.pid = child.pid;
    this.closed = new Promise(resolve => this.child.once("error", () => resolve()).once("close", () => resolve()));
    this.child.stdin.on("error", () => undefined);
    this.child.stdout.setEncoding("utf8").on("data", (chunk: string) => this.text += chunk);
  }

  public static start(file: string, environment: NodeJS.ProcessEnv): WindowsShellListing {
    return new WindowsShellListing(spawn(file, ["-NoProfile", "-NonInteractive", "-Command", WindowsShellListing.SCRIPT], { env: environment, stdio: ["pipe", "pipe", "ignore"], windowsHide: true }));
  }

  public async readAsync(signal: AbortSignal): Promise<ToolReading> {
    this.text = "";
    const timeout = AbortSignal.timeout(this.limit);
    const isRead = await new Promise<boolean>(resolve => {
      const look = (): void => {
        if (!WindowsShellListing.END.test(this.text))
          return;
        this.child.stdout.off("data", look);
        resolve(true);
      };
      this.child.stdout.on("data", look);
      this.child.stdin.write("\n");
      void this.closed.then(() => resolve(false));
      AbortSignal.any([signal, timeout]).addEventListener("abort", () => resolve(false), { once: true });
    });
    return new ToolReading(this.text, isRead, !isRead && timeout.aborted && !signal.aborted, !isRead && signal.aborted);
  }

  public stop(): void {
    this.child.kill();
  }
}
