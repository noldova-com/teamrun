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
import { LocalEndpoint } from "../../models/local-endpoint.js";
import { FailureDescriber } from "../failure-describer.js";
import type { LocalModel } from "./local-model.js";
import { LocalModelFacts } from "./local-model-facts.js";
import { LocalResources } from "./local-resources.js";
import { LocalSources } from "./local-sources.js";

export class ModelServer {
  public static async checkAsync(endpoint: LocalEndpoint): Promise<SignInCheck> {
    try {
      await LocalSources.listIdsAsync(endpoint, AbortSignal.timeout(LocalResources.checkTimeout));
      return new SignInCheck(AuthStatus.LoggedIn, null, null, null);
    }
    catch (error) {
      return new SignInCheck(AuthStatus.Error, null, null, FailureDescriber.describe(error));
    }
  }

  public static async listAsync(endpoint: LocalEndpoint, modes: readonly ProviderMode[], defaultMode: string | null): Promise<ProviderModelList> {
    let listed: readonly LocalModel[];
    try {
      listed = await LocalSources.listServerAsync(endpoint, AbortSignal.timeout(LocalResources.checkTimeout));
    }
    catch {
      return new ProviderModelList([], null, false, null, false, modes, defaultMode, false, null, true);
    }
    const models = listed.map((t, index) => new ProviderModel(t.id, t.name, t.description, [], index === 0, null, t.facts.images, null, {}, [], null,
      ModelServer.windowsOf(t)));
    return new ProviderModelList(models, true, models.length === 0, null, false, modes, defaultMode);
  }

  public static async withModelAsync(request: TurnRequest, key: string | null, stop: AbortSignal): Promise<TurnRequest> {
    const provider = request.provider;
    const requested = request.requested;
    if (Object.isNull(provider) || Object.isNull(provider.serverAddress) || (!Object.isNull(requested.model) && !Object.isNull(requested.contextWindow)))
      return request;
    const signal = AbortSignal.any([stop, AbortSignal.timeout(LocalResources.checkTimeout)]);
    const endpoint = new LocalEndpoint(provider.serverAddress, key);
    const model = Object.isNull(requested.model) ? (await LocalSources.listIdsAsync(endpoint, signal))[0] : requested.model;
    if (Object.isUndefined(model))
      throw new Error(LocalResources.formatServerEmpty(provider.serverAddress));
    const window = Object.isNull(requested.contextWindow)
      ? (await LocalModelFacts.readAsync(endpoint, model, signal)).contextLength : requested.contextWindow;
    return request.withRequested(new RequestedSettings(requested.kind, model, requested.effort, requested.speed, requested.mode, requested.planFirst, window));
  }

  private static windowsOf(model: LocalModel): ProviderContextWindows {
    const length = model.facts.contextLength;
    return Object.isNull(length)
      ? new ProviderContextWindows([], LocalResources.smallestWindow, LocalResources.largestWindow, false)
      : new ProviderContextWindows([length], length, length, true);
  }
}
