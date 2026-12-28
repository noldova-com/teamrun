/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import { readFileSync, readlinkSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";

import "@noldova/context.core";
import { CliCommandException } from "@noldova/desktop.cli";

import { Resources } from "../resources.js";

export class CommandCaller {
  private readonly platform: NodeJS.Platform;
  private readonly environment: Readonly<Record<string, string | undefined>>;

  public constructor(platform: NodeJS.Platform, environment: Readonly<Record<string, string | undefined>>) {
    this.platform = platform;
    this.environment = environment;
  }

  public async findAsync(parent: number, signal: AbortSignal): Promise<number> {
    if (this.environment[Resources.runAsNodeVariable] !== "1")
      return parent;
    const image = this.environment[Resources.appImageVariable];
    if (this.platform === Resources.linuxPlatform && !Object.isUndefined(image)) {
      const caller = CommandCaller.parentOfRelay(parent);
      // Extract-and-run leaves the AppImage process waiting for the command-line relay.
      return CommandCaller.runsImage(caller, image) ? CommandCaller.parentOfRelay(caller) : caller;
    }
    if (this.platform !== Resources.windowsPlatform)
      return parent;

    const root = this.environment[Resources.systemRootVariable];
    if (Object.isUndefined(root) || !isAbsolute(root))
      throw new CliCommandException(Resources.callerUnavailableCode, Resources.callerUnavailable);
    const program = join(root, ...Resources.windowsPowerShell);
    try {
      const result = await promisify(execFile)(program, Resources.formatCallerArguments(parent), {
        signal, windowsHide: true, timeout: Resources.callerLookupTimeout, encoding: "utf8"
      });
      const caller = result.stdout.trim();
      const id = caller.length === 0 ? parent : Number(caller);
      if (Number.isSafeInteger(id) && id > 0)
        return id;
    }
    catch {
      signal.throwIfAborted();
    }
    throw new CliCommandException(Resources.callerUnavailableCode, Resources.callerUnavailable);
  }

  private static runsImage(pid: number, image: string): boolean {
    try {
      return readlinkSync(Resources.formatProcessExecutable(pid)) === image;
    }
    catch {
      // A caller can protect its executable path. Its process id still identifies it.
      return false;
    }
  }

  private static parentOfRelay(relay: number): number {
    try {
      const stat = readFileSync(Resources.formatProcessStat(relay), "utf8");
      const caller = Number(Resources.processParentPattern.exec(stat.slice(stat.lastIndexOf(")")))?.[1]);
      if (caller > 1)
        return caller;
    }
    catch {
      // The relay can exit between reading its id and opening its status.
    }
    throw new CliCommandException(Resources.cancelledCode, Resources.questionCancelled);
  }
}
