/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SignInCheck, type TurnRequest } from "@noldova/teamrun.core";
import { AuthStatus, ProviderContextWindows, type ProviderMode, ProviderModel, ProviderModelList, RequestedSettings } from "@noldova/teamrun.protocol";
import { FailureDescriber } from "../failure-describer.js";
import type { LocalModel } from "./local-model.js";
import { LocalModelFacts } from "./local-model-facts.js";
import { LocalResources } from "./local-resources.js";
import { LocalSources } from "./local-sources.js";
import { LocalThinking } from "./local-thinking.js";
import { ServedModel } from "./served-model.js";
import type { ToolThinking } from "./tool-thinking.js";

export class ModelServer {
  public static async checkAsync(address: string): Promise<SignInCheck> {
    try {
      await LocalSources.listIdsAsync(address, AbortSignal.timeout(LocalResources.checkTimeout));
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, null, FailureDescriber.describe(error));
    }
  }

  public static async listAsync(address: string, modes: readonly ProviderMode[], defaultMode: string | null, tool: ToolThinking): Promise<ProviderModelList> {
    let listed: readonly LocalModel[];
    try {
      listed = await LocalSources.listServerAsync(address, AbortSignal.timeout(LocalResources.checkTimeout));
    }
    catch {
      return new ProviderModelList([], null, false, null, false, modes, defaultMode, false, null, true);
    }
    const models = listed.map((t, index) => {
      const levels = tool.levelsOf(t.facts.thinking);
      return new ProviderModel(t.id, t.name, t.description, levels, index === 0, null, t.facts.images, tool.recommendedOf(t.facts.thinking),
        LocalThinking.namesOf(levels), [], null, ModelServer.windowsOf(t), null, tool.configuredOf(t.facts.thinking));
    });
    return new ProviderModelList(models, true, models.length === 0, null, false, modes, defaultMode);
  }

  public static async withModelAsync(request: TurnRequest, tool: ToolThinking, stop: AbortSignal): Promise<TurnRequest> {
    const served = await ModelServer.servedAsync(request, tool, stop);
    return Object.isNull(served) ? request : ModelServer.withServed(request, served);
  }

  public static async servedAsync(request: TurnRequest, tool: ToolThinking, stop: AbortSignal): Promise<ServedModel | null> {
    const provider = request.provider;
    if (Object.isNull(provider) || Object.isNull(provider.serverAddress))
      return null;
    const requested = request.requested;
    const signal = AbortSignal.any([stop, AbortSignal.timeout(LocalResources.checkTimeout)]);
    const model = Object.isNull(requested.model) ? (await LocalSources.listIdsAsync(provider.serverAddress, signal))[0] : requested.model;
    if (Object.isUndefined(model))
      throw new Error(LocalResources.formatServerEmpty(provider.serverAddress));
    const facts = await LocalModelFacts.readAsync(provider.serverAddress, model, signal);
    return new ServedModel(provider.serverAddress, model, requested.contextWindow ?? facts.contextLength, tool.settle(facts.thinking, requested.effort));
  }

  public static withServed(request: TurnRequest, served: ServedModel): TurnRequest {
    const requested = request.requested;
    return request.withRequested(new RequestedSettings(requested.kind, served.model, served.effort, requested.speed, requested.mode, requested.planFirst,
      served.window));
  }

  private static windowsOf(model: LocalModel): ProviderContextWindows {
    const length = model.facts.contextLength;
    return Object.isNull(length)
      ? new ProviderContextWindows([], LocalResources.smallestWindow, null, false)
      : new ProviderContextWindows([length], length, length, true);
  }
}
