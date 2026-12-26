/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import {
  type IRuntimePartContext, type LeftProgram, LeftProgramEnd, type OwnedProcess, ProcessRequest, SecretInput, UpdatePreparingException
} from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { LeftWork, Resources as CoreResources } from "@noldova/teamrun.core";
import {
  type IProcessStarter, InvalidOperationException, type ProcessCommand, type ProcessOrigin, Resources as ProvidersResources, SharedMcpLauncher, StartedProcess
} from "@noldova/teamrun.providers";

import { ProcessNotStartedException } from "../exceptions/process-not-started.exception.js";
import { Resources } from "../resources.js";

export class RuntimeProcessStarter implements IProcessStarter {
  private readonly context: IRuntimePartContext;
  private readonly workFolder: string;
  private readonly platform: string;
  private readonly onRefused: ((origin: ProcessOrigin | null) => void) | null;

  public constructor(context: IRuntimePartContext, workFolder: string, platform: string, onRefused: ((origin: ProcessOrigin | null) => void) | null = null) {
    this.context = context;
    this.workFolder = workFolder;
    this.platform = platform;
    this.onRefused = onRefused;
  }

  public get isPaused(): boolean {
    return this.context.updates.isPreparing;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal: AbortSignal | null = null,
    expectedFolder: string | null = null): StartedProcess {
    const variables = RuntimeProcessStarter.toVariables(SharedMcpLauncher.environmentToStart(this.platform, environment));
    const started = new StartedProcess();
    const value = Object.isNull(command.secret) ? null : command.secret.take();
    if (!Object.isNull(command.secret) && Object.isNull(value)) {
      queueMicrotask(() => RuntimeProcessStarter.refuse(started, new InvalidOperationException(ProvidersResources.processSecretSpent)));
      return started;
    }
    const secret = Object.isNull(value) ? null : new SecretInput(value);
    const request = new ProcessRequest(command.executable, command.arguments, directory ?? this.workFolder, variables, [],
      Object.isNull(signal) ? undefined : signal, command.isVerbatim, secret, expectedFolder);
    this.context.startProcessAsync(request).then(
      owned => RuntimeProcessStarter.attach(started, owned),
      (error: unknown) => {
        this.context.log.write(Resources.formatProgramNotStarted(path.basename(command.executable), command.origin, CoreResources.formatFailureKind(error)));
        if (error instanceof UpdatePreparingException)
          this.onRefused?.(command.origin);
        RuntimeProcessStarter.refuse(started, error instanceof Error ? error : new ProcessNotStartedException(path.basename(command.executable), error));
      });

    return started;
  }

  public async readEnvironmentAsync(_own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return { ...await this.context.readEnvironmentAsync() };
  }

  private static attach(started: StartedProcess, owned: OwnedProcess): void {
    started.attach(owned.processId, owned.input, owned.output, owned.errors, async () => {
      await owned.stopAsync();
    });
    const left = owned.left.then(t => Object.isNull(t) ? null : RuntimeProcessStarter.leftOf(started, t));
    void owned.exited.then(exit => started.end(exit.code, exit.signal, left));
  }

  private static leftOf(started: StartedProcess, left: LeftProgram): LeftWork {
    return new LeftWork(left.ended.then(t => t === LeftProgramEnd.Ended), () => left.stopAsync(), read => started.onLateOutput(read));
  }

  private static refuse(started: StartedProcess, error: Error): void {
    started.fail(error);
    started.end(null, null);
  }

  private static toVariables(environment: NodeJS.ProcessEnv): Record<string, string> {
    const variables: Record<string, string> = {};
    for (const [name, value] of Object.entries(environment))
      if (!Object.isUndefined(value) && Resources.environmentNamePattern.test(name) && name !== Resources.crashPipeVariable)
        variables[name] = value;

    return variables;
  }
}
