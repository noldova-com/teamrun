/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { type Provider, RequestedSettings } from "@noldova/teamrun.protocol";

import { CheckerReach } from "../../enums/checker-reach.js";
import { TurnOutcome } from "../../enums/turn-outcome.js";
import { WorkCheckException } from "../../exceptions/work-check.exception.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import type { CheckerReading } from "../../models/checker-reading.js";
import type { RunningCheck } from "../../models/running-check.js";
import { TurnRequest } from "../../models/turn-request.js";
import type { TurnResult } from "../../models/turn-result.js";
import { Resources } from "../../resources.js";
import type { EngineServices } from "../engine/engine-services.js";
import { ReadOnlyLaunch } from "../engine/read-only-launch.js";
import { CheckQuestions } from "./check-questions.js";
import { CheckerTurn } from "./checker-turn.js";

export class CheckerSession {
  private readonly services: EngineServices;
  private readonly callbacks: IEngineCallbacks;
  private readonly planUsage: IPlanUsageService | null;
  private readonly running: RunningCheck;
  private readonly folder: string;
  private readonly requireOpenAsync: () => Promise<void>;
  private session: string | null = null;
  private providerId: string | null = null;

  public constructor(services: EngineServices, callbacks: IEngineCallbacks, planUsage: IPlanUsageService | null, running: RunningCheck, folder: string,
    requireOpenAsync: () => Promise<void>) {
    this.services = services;
    this.callbacks = callbacks;
    this.planUsage = planUsage;
    this.running = running;
    this.folder = folder;
    this.requireOpenAsync = requireOpenAsync;
  }

  public static async reachOfAsync(adapter: IProviderAdapter): Promise<CheckerReach> {
    return await adapter.checkerReachAsync?.() ?? CheckerReach.None;
  }

  public async askAsync(prompt: string): Promise<CheckerReading> {
    const { checker } = this.running.check;
    const reading = await this.turnAsync(prompt, prompt) ?? await this.turnAsync(Resources.workCheckAgain, prompt);
    if (Object.isNull(reading))
      throw new WorkCheckException(Resources.formatWorkCheckUnread(checker));
    return reading;
  }

  private async turnAsync(question: string, freshPrompt: string): Promise<CheckerReading | null> {
    const { check: { chatId, checker, checkerId, provider: chosen }, signal } = this.running;
    const teammate = await this.services.teammates.findAsync(checkerId);
    if (Object.isNull(teammate))
      throw new WorkCheckException(Resources.formatWorkCheckGone(checker));
    const { providerId } = await this.services.chats.teammateInAsync(teammate, chatId);
    const provider = await this.services.providers.findAsync(providerId);
    if (Object.isNull(provider) || !this.callbacks.canReply(provider))
      throw new WorkCheckException(Resources.formatWorkCheckGone(checker));
    const adapter = this.services.registry.get(provider.kind);
    if (adapter.descriptor.displayName !== chosen)
      throw new WorkCheckException(Resources.formatWorkCheckMoved(checker));
    if (provider.id !== this.providerId)
      this.session = null;
    this.providerId = provider.id;
    const own = await this.callbacks.teammateSettingsOfAsync(teammate, provider.kind, chatId, AnswerLimit.none);
    const account = this.planUsage?.accountOf(provider.id);
    const turn = new CheckerTurn((windows, readAt) => {
      if (this.planUsage?.accountOf(provider.id) === account)
        this.planUsage?.record(provider.kind, provider.id, windows, readAt);
    });
    const result = await this.services.registry.usingAsync(adapter, () => this.runAsync(adapter, provider, own, question, freshPrompt, turn), signal);
    signal.throwIfAborted();
    if (result.outcome !== TurnOutcome.Completed)
      throw new WorkCheckException(result.error ?? Resources.formatWorkCheckBroken(checker));
    return CheckQuestions.readReading(turn.answer);
  }

  private async runAsync(adapter: IProviderAdapter, provider: Provider, own: RequestedSettings, question: string, freshPrompt: string, turn: CheckerTurn)
    : Promise<TurnResult> {
    const reach = await CheckerSession.reachOfAsync(adapter);
    const result = reach === CheckerReach.Folder ? await this.readFolderAsync(adapter, provider, own, question, freshPrompt, turn)
      : reach === CheckerReach.Material ? await this.readMaterialAsync(adapter, provider, own, freshPrompt, turn) : null;
    if (Object.isNullOrUndefined(result))
      throw new WorkCheckException(Resources.formatWorkCheckNotKept(this.running.check.provider));
    return result;
  }

  private async readFolderAsync(adapter: IProviderAdapter, provider: Provider, own: RequestedSettings, question: string, freshPrompt: string,
    turn: CheckerTurn): Promise<TurnResult> {
    const requested = new RequestedSettings(own.kind, own.model, own.effort, own.speed, adapter.explorerMode, false, own.contextWindow);
    const request = TurnRequest.reading(ReadOnlyLaunch.providerOf(provider), this.folder, Object.isNull(this.session) ? freshPrompt : question, requested,
      this.session, freshPrompt, this.requireOpenAsync);
    await this.requireOpenAsync();
    const result = await adapter.runTurn(request, turn, this.running.signal);
    this.session = result.nativeSessionId;
    return result;
  }

  private async readMaterialAsync(adapter: IProviderAdapter, provider: Provider, own: RequestedSettings, prompt: string, turn: CheckerTurn)
    : Promise<TurnResult | null | undefined> {
    this.session = null;
    const folder = join(this.services.context.dataDirectory, Resources.checkSessionsDirectoryName);
    mkdirSync(folder, { recursive: true });
    const request = TurnRequest.answering(ReadOnlyLaunch.providerOf(provider), folder, prompt,
      new RequestedSettings(own.kind, own.model, own.effort, own.speed, null, false, own.contextWindow), this.requireOpenAsync);
    await this.requireOpenAsync();
    return adapter.askIsolated?.(request, turn, this.running.signal);
  }
}
