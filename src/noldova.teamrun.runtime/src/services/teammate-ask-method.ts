/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir } from "node:fs/promises";

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { ShellClients } from "@noldova/desktop.protocol";
import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import {
  type IPlanUsageService, type IProvidersService, type ProviderKindRegistry, SharedMcpValues, type TeammatesService, SummaryTurn, TurnOutcome, TurnRequest
} from "@noldova/teamrun.core";
import { AuthStatus, MethodName, ReplyAction, RequestedSettings, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ClaudeAdapter, LocalAdapter, PiAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import { DispatchedMethod } from "./dispatched-method.js";

export class TeammateAskMethod implements IMethodHandler {
  private readonly teammates: TeammatesService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly plans: IPlanUsageService;
  private readonly folder: string;

  public constructor(teammates: TeammatesService, providers: IProvidersService, registry: ProviderKindRegistry, plans: IPlanUsageService, folder: string) {
    this.teammates = teammates;
    this.providers = providers;
    this.registry = registry;
    this.plans = plans;
    this.folder = folder;
  }

  public async handleAsync(context: RequestContext): Promise<JsonValue> {
    if (context.client !== ShellClients.commandLine)
      return Resources.askUnsupported;
    const { signal, payload } = context;
    const reader = JsonReader.fromValue(payload);
    const text = reader.readNonBlankString(ProtocolResources.textField);
    const schema = reader.hasField(Resources.askSchemaField) ? reader.readObject(Resources.askSchemaField).toJson() : null;
    const teammate = await this.teammates.findAsync(reader.readNonBlankString(Resources.teammateIdField));
    if (Object.isNull(teammate))
      return Resources.askUnsupported;
    const provider = await this.providers.findAsync(teammate.providerId);
    if (Object.isNull(provider) || !provider.enabled || !this.registry.has(provider.kind))
      return Resources.askUnsupported;
    const adapter = this.registry.get(provider.kind);
    if (!(adapter instanceof ClaudeAdapter || adapter instanceof LocalAdapter || adapter instanceof PiAdapter) || Object.isUndefined(adapter.askIsolated))
      return Resources.askUnsupported;
    if (provider.authStatus === AuthStatus.LoggedOut || provider.authStatus === AuthStatus.Expired)
      return Resources.askSignIn;
    const pool = adapter.descriptor.limitPoolOf(teammate.model);
    if (this.plans.list().some(t => t.providerId === provider.id && (Object.isNull(t.pool) || t.pool === pool)
      && t.usedUp && (Object.isNull(t.usedUpUntil) || Date.parse(t.usedUpUntil) > Date.now())))
      return Resources.askLimit;

    const requested = new RequestedSettings(provider.kind, teammate.model, teammate.effort, teammate.speed);
    const request = new TurnRequest(provider, this.folder, Resources.formatQuestion(text, schema), requested, null, [], null, null, {}, false, null, [], null,
      undefined, SharedMcpValues.none, null, true, null, false, null, [], null, false, undefined, undefined, schema, true);
    const listener = new SummaryTurn(null, (windows, at) => this.plans.record(provider.kind, provider.id, windows, at));
    try {
      signal.throwIfAborted();
      await mkdir(this.folder, { recursive: true });
      const result = await this.registry.usingAsync(adapter, () => {
        signal.throwIfAborted();
        return adapter.askIsolated(request, listener, signal);
      }, signal);
      if (signal.aborted || result?.outcome === TurnOutcome.Interrupted)
        return Resources.askCancelled;
      if (Object.isNull(result))
        return Resources.askUnsupported;
      if (result.action === ReplyAction.SignIn)
        return Resources.askSignIn;
      if (!Object.isNull(result.limit))
        return Resources.askLimit;
      const text = listener.text;
      if (result.outcome !== TurnOutcome.Completed || text.length === 0)
        return Resources.askFailed;
      return DispatchedMethod.replyOf(MethodName.TeammateAsk, payload, {
        [ProtocolResources.textField]: text, [ProtocolResources.askUsageField]: listener.usage?.toJson() ?? null
      });
    }
    catch {
      return signal.aborted ? Resources.askCancelled : Resources.askFailed;
    }
    finally {
      if (!Object.isNull(listener.usage))
        await this.teammates.recordAskUsageAsync(teammate.id, listener.usage);
    }
  }
}
