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
import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { Resources } from "../../resources.js";
import { SharedMcpLauncher } from "../mcp/shared-mcp-launcher.js";
import type { ProcessTerminator } from "./process-terminator.js";
import { StartedProcess } from "./started-process.js";

export class NodeProcessStarter implements IProcessStarter {
  private readonly terminator: ProcessTerminator;
  private readonly refusals: WeakMap<StartedProcess, Promise<void>> = new WeakMap();

  public constructor(terminator: ProcessTerminator) {
    this.terminator = terminator;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal: AbortSignal | null = null): StartedProcess {
    const started = new StartedProcess();
    const child = spawn(command.executable, command.arguments, {
      ...(Object.isNull(directory) ? {} : { cwd: directory }),
      env: SharedMcpLauncher.environmentToStart(process.platform, environment),
      stdio: Object.isNull(command.secret) ? "pipe" : [...Resources.secretStdio],
      detached: command.ownsGroup && process.platform !== Resources.windowsPlatform,
      windowsHide: true,
      windowsVerbatimArguments: command.isVerbatim
    });
    child.once(Resources.spawnEvent, () => this.attach(started, child, command.secret, signal));
    child.on(Resources.errorEvent, (error: Error) => started.fail(error));
    child.once(Resources.exitEvent, () => this.endOnceAnnounced(started, child));
    child.once(Resources.closeEvent, (code: number | null, signal: NodeJS.Signals | null) => this.end(started, code, signal));

    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return Promise.resolve(own);
  }

  private attach(started: StartedProcess, child: ChildProcess, secret: ProcessSecret | null, signal: AbortSignal | null): void {
    const { stdout, stderr } = child;
    if (!Object.isNull(stdout) && !Object.isNull(stderr))
      started.listen(stdout, stderr);
    if (Object.isNull(secret)) {
      this.announce(started, child);
      return;
    }
    const pipe = child.stdio[Resources.processSecretDescriptor];
    if (NodeProcessStarter.isAborted(signal) || !(pipe instanceof Writable)) {
      this.refuse(started, child, Resources.processSecretUndelivered);
      return;
    }
    const value = secret.take();
    if (Object.isNull(value)) {
      this.refuse(started, child, Resources.processSecretSpent);
      return;
    }
    const delivered = new AbortController();
    if (!Object.isNull(signal))
      signal.addEventListener(Resources.abortEvent, () => {
        delivered.abort();
        pipe.destroy();
        this.refuse(started, child, Resources.processSecretUndelivered);
      }, { once: true, signal: delivered.signal });
    pipe.on(Resources.errorEvent, NodeProcessStarter.ignore);
    pipe.end(`${value}${Resources.lineSeparator}`, (error?: Error | null) => {
      if (delivered.signal.aborted)
        return;
      delivered.abort();
      if (!Object.isNullOrUndefined(error))
        this.refuse(started, child, Resources.processSecretUndelivered);
      else
        this.announce(started, child);
    });
  }

  private static isAborted(signal: AbortSignal | null): boolean {
    return !Object.isNull(signal) && signal.aborted;
  }

  private static ignore(): void {
    return;
  }

  private announce(started: StartedProcess, child: ChildProcess): void {
    const { stdin } = child;
    if (!Object.isNull(stdin))
      started.attachInput(Number(child.pid), stdin, () => this.terminator.stopAsync(child));
    this.endOnceAnnounced(started, child);
  }

  private endOnceAnnounced(started: StartedProcess, child: ChildProcess): void {
    if (!Object.isUndefined(started.pid) && !(Object.isNull(child.exitCode) && Object.isNull(child.signalCode)))
      this.end(started, child.exitCode, child.signalCode);
  }

  private end(started: StartedProcess, code: number | null, signal: NodeJS.Signals | null): void {
    if (started.hasExited)
      return;
    const refusal = this.refusals.get(started);
    if (Object.isUndefined(refusal))
      started.end(code, signal);
    else
      void refusal.then(() => started.end(code, signal));
  }

  private refuse(started: StartedProcess, child: ChildProcess, reason: string): void {
    this.refusals.set(started, this.terminator.stopAsync(child).then(() => reason, (error: Error) => Resources.formatRefusedStillRunning(reason, error))
      .then(message => started.fail(new InvalidOperationException(message))));
  }
}
