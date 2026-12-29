/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { type ProviderMode, RequestedSettings } from "@noldova/teamrun.protocol";

import { TurnOutcome } from "../../enums/turn-outcome.js";
import { WorkCheckException } from "../../exceptions/work-check.exception.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import type { CheckerReading } from "../../models/checker-reading.js";
import type { RunningCheck } from "../../models/running-check.js";
import { TurnRequest } from "../../models/turn-request.js";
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

  public static readingModeOf(adapter: IProviderAdapter): string | null {
    const isReading = (mode: ProviderMode): boolean => mode.readOnly && mode.id !== adapter.planMode;
    return adapter.explorerMode ?? adapter.modes.find(isReading)?.id ?? null;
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
    const mode = CheckerSession.readingModeOf(adapter);
    if (Object.isNull(mode))
      throw new WorkCheckException(Resources.formatWorkCheckGone(checker));
    const own = await this.callbacks.teammateSettingsOfAsync(teammate, provider.kind, chatId, false);
    const requested = new RequestedSettings(own.kind, own.model, own.effort, own.speed, mode, false, own.contextWindow);
    const account = this.planUsage?.accountOf(provider.id);
    const turn = new CheckerTurn((windows, readAt) => {
      if (this.planUsage?.accountOf(provider.id) === account)
        this.planUsage?.record(provider.kind, provider.id, windows, readAt);
    });
    const request = TurnRequest.reading(ReadOnlyLaunch.providerOf(provider), this.folder, Object.isNull(this.session) ? freshPrompt : question, requested,
      this.session, freshPrompt);
    const result = await this.services.registry.usingAsync(adapter, async () => {
      await this.requireOpenAsync();
      return adapter.runTurn(request, turn, signal);
    }, signal);
    signal.throwIfAborted();
    if (result.outcome !== TurnOutcome.Completed)
      throw new WorkCheckException(result.error ?? Resources.formatWorkCheckBroken(checker));
    this.session = result.nativeSessionId;
    return CheckQuestions.readReading(turn.answer);
  }
}
