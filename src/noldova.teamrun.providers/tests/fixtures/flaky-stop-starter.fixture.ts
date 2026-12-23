/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IProcessStarter, NodeProcessStarter, type ProcessCommand, ProcessTerminator, type StartedProcess } from "@noldova/teamrun.providers";

export class FlakyStopStarter implements IProcessStarter, Disposable {
  private readonly inner: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform));
  private readonly providerEnvironment: NodeJS.ProcessEnv;
  private readonly disposal: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private refusals: number;
  public holding: Promise<void> = Promise.resolve();
  public readonly holds: Map<number, Promise<void>> = new Map<number, Promise<void>>();
  public stopsAsked: number = 0;

  public constructor(providerEnvironment: NodeJS.ProcessEnv, refusals: number) {
    this.providerEnvironment = providerEnvironment;
    this.refusals = refusals;
  }

  public get refusalsUsed(): boolean {
    return this.refusals === 0;
  }

  public start(command: ProcessCommand, environment: NodeJS.ProcessEnv, directory: string | null): StartedProcess {
    if (Object.isNullOrUndefined(command.origin?.providerId))
      return this.inner.start(command, environment, directory);

    const started = this.inner.start(command, { ...environment, ...this.providerEnvironment }, directory);
    const stop = started.stopAsync.bind(started);
    started.stopAsync = async (): Promise<void> => {
      const hold = this.holds.get(this.stopsAsked);
      this.stopsAsked++;
      await Promise.race([Object.isUndefined(hold) ? this.holding : hold, this.disposal.promise]);
      if (this.refusals === 0)
        return stop();
      this.refusals--;
      throw new Error("stop refused");
    };
    return started;
  }

  public readEnvironmentAsync(own: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return this.inner.readEnvironmentAsync(own);
  }

  public [Symbol.dispose](): void {
    this.refusals = 0;
    this.disposal.resolve();
  }
}
