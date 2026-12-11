/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { Writable } from "node:stream";

import "@noldova/context.core";

import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import type { ProcessCommand } from "../../models/process-command.js";
import type { ProcessSecret } from "../../models/process-secret.js";
import { Resources } from "../../resources.js";
import { SharedMcpLauncher } from "../mcp/shared-mcp-launcher.js";
import type { ProcessTerminator } from "./process-terminator.js";
import { StartedProcess } from "./started-process.js";

export class NodeProcessStarter implements IProcessStarter {
  private readonly terminator: ProcessTerminator;

  public constructor(terminator: ProcessTerminator) {
    this.terminator = terminator;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    const started = new StartedProcess();
    const child = spawn(command.executable, command.arguments, {
      ...(Object.isNull(directory) ? {} : { cwd: directory }),
      env: SharedMcpLauncher.environmentToStart(process.platform, environment),
      stdio: Object.isNull(command.secret) ? "pipe" : [...Resources.secretStdio],
      detached: command.ownsGroup && process.platform !== Resources.windowsPlatform,
      windowsHide: true,
      windowsVerbatimArguments: command.isVerbatim
    });
    child.once(Resources.spawnEvent, () => this.attach(started, child, command.secret));
    child.on(Resources.errorEvent, (error: Error) => started.fail(error));
    child.once(Resources.closeEvent, (code: number | null, signal: NodeJS.Signals | null) => started.end(code, signal));

    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }

  private attach(started: StartedProcess, child: ChildProcess, secret: ProcessSecret | null): void {
    NodeProcessStarter.hand(child, secret);
    const { stdin, stdout, stderr } = child;
    if (!Object.isNull(stdin) && !Object.isNull(stdout) && !Object.isNull(stderr))
      started.attach(Number(child.pid), stdin, stdout, stderr, () => this.terminator.terminate(child));
  }

  private static hand(child: ChildProcess, secret: ProcessSecret | null): void {
    const pipe = child.stdio[Resources.processSecretDescriptor];
    if (Object.isNull(secret) || !(pipe instanceof Writable))
      return;
    pipe.on(Resources.errorEvent, NodeProcessStarter.ignore);
    pipe.end(`${secret.reveal()}${Resources.lineSeparator}`);
  }

  private static ignore(): void {
    return;
  }
}
