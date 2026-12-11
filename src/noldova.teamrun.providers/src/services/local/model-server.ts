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
import { ServedModel } from "./served-model.js";

export class ModelServer {
  public static async checkAsync(address: string, key: string | null): Promise<SignInCheck> {
    try {
      await LocalSources.listIdsAsync(address, AbortSignal.timeout(LocalResources.checkTimeout), key);
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, null, FailureDescriber.describe(error));
    }
  }

  public static async listAsync(address: string, modes: readonly ProviderMode[], defaultMode: string | null, key: string | null): Promise<ProviderModelList> {
    let listed: readonly LocalModel[];
    try {
      listed = await LocalSources.listServerAsync(address, AbortSignal.timeout(LocalResources.checkTimeout), key);
    }
    catch {
      return new ProviderModelList([], null, false, null, false, modes, defaultMode, false, null, true);
    }
    const models = listed.map((t, index) => new ProviderModel(t.id, t.name, t.description, [], index === 0, null, t.facts.images, null, {}, [], null,
      ModelServer.windowsOf(t)));
    return new ProviderModelList(models, true, models.length === 0, null, false, modes, defaultMode);
  }

  public static async withModelAsync(request: TurnRequest, stop: AbortSignal): Promise<TurnRequest> {
    const served = await ModelServer.servedAsync(request, stop, null);
    return Object.isNull(served) ? request : ModelServer.withServed(request, served);
  }

  public static async servedAsync(request: TurnRequest, stop: AbortSignal, key: string | null): Promise<ServedModel | null> {
    const provider = request.provider;
    if (Object.isNull(provider) || Object.isNull(provider.serverAddress))
      return null;
    const requested = request.requested;
    const signal = AbortSignal.any([stop, AbortSignal.timeout(LocalResources.checkTimeout)]);
    const model = Object.isNull(requested.model) ? (await LocalSources.listIdsAsync(provider.serverAddress, signal, key))[0] : requested.model;
    if (Object.isUndefined(model))
      throw new Error(LocalResources.formatServerEmpty(provider.serverAddress));
    const window = Object.isNull(requested.contextWindow)
      ? (await LocalModelFacts.readAsync(provider.serverAddress, model, signal, key)).contextLength : requested.contextWindow;
    return new ServedModel(provider.serverAddress, model, window);
  }

  public static withServed(request: TurnRequest, served: ServedModel): TurnRequest {
    const requested = request.requested;
    return request.withRequested(new RequestedSettings(requested.kind, served.model, requested.effort, requested.speed, requested.mode, requested.planFirst,
      served.window));
  }

  private static windowsOf(model: LocalModel): ProviderContextWindows {
    const length = model.facts.contextLength;
    return Object.isNull(length)
      ? new ProviderContextWindows([], LocalResources.smallestWindow, LocalResources.largestWindow, false)
      : new ProviderContextWindows([length], length, length, true);
  }
}
