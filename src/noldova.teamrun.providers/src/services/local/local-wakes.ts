/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ITurnListener, TurnDetail, TurnOutcome, TurnRequest, TurnResult, type TurnTools, type TurnWake, type WakeTurn } from "@noldova/teamrun.core";
import { DetailKind, ObservedSettings, RequestedSettings } from "@noldova/teamrun.protocol";

import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";

export class LocalWakes {
  private readonly sessionId: string;
  private readonly run: (request: TurnRequest, listener: ITurnListener, signal: AbortSignal) => Promise<TurnResult>;

  public constructor(sessionId: string, run: (request: TurnRequest, listener: ITurnListener, signal: AbortSignal) => Promise<TurnResult>) {
    this.sessionId = sessionId;
    this.run = run;
  }

  public async startAsync(wake: TurnWake, listener: ITurnListener, last: TurnRequest, take: () => string | null): Promise<boolean> {
    const target = await listener.onWakeAsync(wake);
    if (Object.isNull(target))
      return false;
    const stop = new AbortController();
    const settled = Promise.withResolvers<boolean>();
    let hasRun = false;
    let tools: TurnTools | null = null;
    target.onInterrupt(() => {
      stop.abort();
      if (hasRun)
        return;
      hasRun = true;
      target.end(this.endOf(last, TurnOutcome.Interrupted, null));
      settled.resolve(false);
    });
    await target.onToolsAsync(opened => {
      tools = opened;
      return Promise.resolve();
    });
    target.onFollowed(() => {
      if (hasRun)
        return;
      hasRun = true;
      settled.resolve(this.runAsync(target, last, tools, take, stop.signal));
    });
    return await settled.promise;
  }

  private async runAsync(target: WakeTurn, last: TurnRequest, tools: TurnTools | null, take: () => string | null, signal: AbortSignal): Promise<boolean> {
    try {
      const reach = await target.reachAsync();
      const edits = await target.instructionEditsNowAsync();
      const prompt = take();
      if (Object.isNull(prompt)) {
        await target.onDetailAsync(new TurnDetail(DetailKind.Note, LocalResources.wakeTaken, null, null));
        target.end(this.endOf(last, TurnOutcome.Completed, null));
        return true;
      }
      const asked = last.requested;
      const planFirst = await target.plansFirstNowAsync();
      const mode = reach?.readOnly === true && !planFirst ? LocalResources.readOnlyMode : target.mode ?? asked.mode;
      const requested = new RequestedSettings(asked.kind, asked.model, asked.effort, asked.speed, mode, planFirst, asked.contextWindow);
      const account = Object.isNull(reach) ? last.provider : reach.provider;
      const reached = Object.isNull(reach) ? last.sharedServers : reach.sharedServers.filter(t => last.sharedServers.some(server => server.name === t.name));
      const servers = planFirst ? [] : reached;
      target.end(await this.run(new TurnRequest(account ?? last.provider, last.workingDirectory, prompt, requested, this.sessionId, [], last.instructions, null,
        { ...last.environment, ...target.environment }, last.compacts, tools, servers, null, target.adoptSender.bind(target), last.sharedValues,
        last.instructionsWithoutTools, false, null, last.compactsWhenIdle, last.scratchDirectory, last.extraDirectories, last.memory, last.delegates, edits,
        stop => target.selectServersAsync(account, stop)), target, signal));
    }
    catch (error) {
      target.end(this.endOf(last, TurnOutcome.Failed, FailureDescriber.describe(error)));
    }
    return true;
  }

  private endOf(last: TurnRequest, outcome: TurnOutcome, error: string | null): TurnResult {
    return new TurnResult(outcome, this.sessionId, new ObservedSettings(LocalResources.kindId, last.requested.model, last.requested.effort, null), error);
  }
}
