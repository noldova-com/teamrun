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
import { PiAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import { AskAccounts } from "./ask-accounts.js";
import { DispatchedMethod } from "./dispatched-method.js";

export class TeammateAskMethod implements IMethodHandler {
  private readonly teammates: TeammatesService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly plans: IPlanUsageService;
  private readonly folder: string;
  private readonly accounts: AskAccounts;
  private readonly method: MethodName;

  public constructor(teammates: TeammatesService, providers: IProvidersService, registry: ProviderKindRegistry, plans: IPlanUsageService, folder: string,
    accounts: AskAccounts, method: MethodName) {
    this.teammates = teammates;
    this.providers = providers;
    this.registry = registry;
    this.plans = plans;
    this.folder = folder;
    this.accounts = accounts;
    this.method = method;
  }

  public async handleAsync(context: RequestContext): Promise<JsonValue> {
    if (context.client !== ShellClients.commandLine)
      return Resources.askUnsupported;
    const { signal, payload } = context;
    const reader = JsonReader.fromValue(payload);
    const text = reader.readNonBlankString(ProtocolResources.textField);
    const schema = reader.hasField(Resources.askSchemaField) ? reader.readObject(Resources.askSchemaField).toJson() : null;
    const direct = this.method === MethodName.ModelAsk;
    const teammate = direct ? null : await this.teammates.findAsync(reader.readNonBlankString(Resources.teammateIdField));
    if (!direct && Object.isNull(teammate))
      return Resources.askMissingTeammate;
    const id = teammate?.providerId ?? reader.readNonBlankString(Resources.providerIdField);
    const model = Object.isNull(teammate) ? reader.readOptionalString(Resources.modelField) ?? null : teammate.model;
    const orders = await this.accounts.listAsync();
    const selected = await this.accounts.selectedIdAsync(orders, id, teammate, model);
    const provider = await this.providers.findAsync(selected);
    if (Object.isNull(provider))
      return Resources.askMissingProvider;
    const adapter = AskAccounts.adapterOf(this.registry, provider);
    if (Object.isNull(adapter))
      return Resources.askUnsupported;
    if (provider.authStatus === AuthStatus.LoggedOut || provider.authStatus === AuthStatus.Expired)
      return Resources.askSignIn;
    const effort = Object.isNull(teammate) ? reader.readOptionalString(Resources.effortField) ?? null : teammate.effort;
    if (direct && Object.isNull(model) && !Object.isNull(effort))
      return Resources.askMissingModel;
    const pool = adapter.descriptor.limitPoolOf(model);
    const limit = this.plans.list().find(t => t.providerId === provider.id && (Object.isNull(t.pool) || t.pool === pool)
      && t.usedUp && (Object.isNull(t.usedUpUntil) || Date.parse(t.usedUpUntil) > Date.now()));
    if (!Object.isUndefined(limit))
      return TeammateAskMethod.limitOf(limit.usedUpUntil);
    if (orders.some(t => t.enabled && t.accounts.includes(selected))) {
      const kept = await this.accounts.limitAsync(selected, model);
      if (!Object.isNull(kept))
        return TeammateAskMethod.limitOf(kept.resetsAt);
    }

    const requested = new RequestedSettings(provider.kind, model, effort, teammate?.speed ?? null);
    const request = new TurnRequest(provider, this.folder, Resources.formatQuestion(text, schema), requested, null, [], null, null, {}, false, null, [], null,
      undefined, SharedMcpValues.none, null, true, null, false, null, [], null, false, undefined, undefined, schema, true);
    const listener = new SummaryTurn(null, (windows, at) => this.plans.record(provider.kind, provider.id, windows, at));
    try {
      signal.throwIfAborted();
      if (direct && !Object.isNull(model)) {
        const catalog = await this.registry.usingAsync(adapter, () => adapter instanceof PiAdapter
          ? adapter.listModels(provider, true, null, null, true) : adapter.listModels(provider, true), signal);
        await this.registry.keepCatalogAsync?.(provider, catalog, true);
        signal.throwIfAborted();
        if (catalog.signedIn === false)
          return Resources.askSignIn;
        if (!catalog.partial && !catalog.awaitsTurn) {
          const choice = catalog.models.find(t => t.id === model && Object.isNull(t.unavailableReason));
          if (Object.isUndefined(choice))
            return Resources.askMissingModel;
          if (!Object.isNull(effort) && !choice.effortLevels?.includes(effort))
            return Resources.askMissingEffort;
        }
      }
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
        return TeammateAskMethod.limitOf(result.limit.resetsAt);
      const text = listener.text;
      if (result.outcome !== TurnOutcome.Completed || text.length === 0)
        return Resources.askFailed;
      return DispatchedMethod.replyOf(this.method, payload, {
        [ProtocolResources.textField]: text, [ProtocolResources.askUsageField]: listener.usage?.toJson() ?? null
      });
    }
    catch {
      return signal.aborted ? Resources.askCancelled : Resources.askFailed;
    }
    finally {
      if (!Object.isNull(teammate) && !Object.isNull(listener.usage))
        await this.teammates.recordAskUsageAsync(teammate.id, listener.usage);
    }
  }

  private static limitOf(resetsAt: string | null): JsonValue {
    return Object.isNull(resetsAt) ? Resources.askLimit : { ...Resources.askLimit, [ProtocolResources.resetsAtField]: new Date(resetsAt).toISOString() };
  }
}
