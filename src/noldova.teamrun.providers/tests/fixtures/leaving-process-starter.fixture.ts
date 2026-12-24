/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { LeftWork } from "@noldova/teamrun.core";
import type { IProcessStarter, IProcessTree, ProcessCommand, StartedProcess } from "@noldova/teamrun.providers";

export class LeavingProcessStarter implements IProcessStarter {
  private readonly inner: IProcessStarter;
  private readonly tree: IProcessTree;

  public constructor(inner: IProcessStarter, tree: IProcessTree) {
    this.inner = inner;
    this.tree = tree;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null, signal: AbortSignal | null = null): StartedProcess {
    const launched = Date.now();
    const started = this.inner.start(command, environment, directory, signal);
    const end = started.end.bind(started);
    started.end = (code, endSignal): void => end(code, endSignal, Promise.resolve(this.leftBy(started, launched)));
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }

  private leftBy(started: StartedProcess, launched: number): LeftWork {
    const ended = Promise.withResolvers<boolean>();
    return new LeftWork(ended.promise, async () => {
      await this.tree.endLeftovers(Number(started.pid), launched, started.endedAt ?? Date.now());
      ended.resolve(true);
      return [];
    }, () => undefined);
  }
}
