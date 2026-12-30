/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { ShellClients } from "@noldova/desktop.protocol";
import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import type { IProvidersService, ProviderKindRegistry, ProviderKindsService, TeammatesService } from "@noldova/teamrun.core";
import { AccountOrder, MethodName, NameOrder, type ProviderModel, Teammate, TeammateName } from "@noldova/teamrun.protocol";
import { ClaudeAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import { AskAccounts } from "./ask-accounts.js";
import { DispatchedMethod } from "./dispatched-method.js";

export class AskListMethod implements IMethodHandler {
  private readonly teammates: TeammatesService;
  private readonly providers: IProvidersService;
  private readonly registry: ProviderKindRegistry;
  private readonly kinds: ProviderKindsService;
  private readonly accounts: AskAccounts;
  private readonly method: MethodName;

  public constructor(teammates: TeammatesService, providers: IProvidersService, registry: ProviderKindRegistry, kinds: ProviderKindsService,
    accounts: AskAccounts, method: MethodName) {
    this.teammates = teammates;
    this.providers = providers;
    this.registry = registry;
    this.kinds = kinds;
    this.accounts = accounts;
    this.method = method;
  }

  public async handleAsync(context: RequestContext): Promise<JsonValue> {
    if (context.client !== ShellClients.commandLine)
      return Resources.askUnsupported;
    const choices = new Map<string, JsonObject>();
    const orders = await this.accounts.listAsync();
    const providers = AccountOrder.sort(NameOrder.sort(await this.providers.listAsync(), t => t.label), orders);
    for (const provider of providers) {
      const adapter = AskAccounts.adapterOf(this.registry, provider);
      if (Object.isNull(adapter))
        continue;
      const claude = adapter instanceof ClaudeAdapter && Object.isNull(provider.serverAddress);
      const label = provider.label;
      const user = provider.identity?.userName;
      const privateLabel = label.includes("@") || (!Object.isUndefined(user)
        && label.toLowerCase().includes(user.toLowerCase()));
      choices.set(provider.id, {
        id: provider.id, displayName: privateLabel ? adapter.descriptor.displayName : label,
        service: claude ? Resources.askClaude : null, company: claude ? Resources.askAnthropic : null
      });
    }
    const rows: JsonObject[] = [];
    if (this.method === MethodName.AskProviderList) {
      for (const [id, provider] of choices) {
        const selected = AskAccounts.selectedId(orders, id, null);
        if (!choices.has(selected))
          continue;
        const models = this.kinds.knownModelsOf(selected).filter(t => Object.isNull(t.unavailableReason)).map(t => AskListMethod.modelOf(t));
        if (models.length > 0)
          rows.push({ ...provider, models });
      }
    }
    else {
      const teammates = await this.teammates.listAsync();
      const colors = Teammate.colorsByCreation(teammates);
      for (const teammate of NameOrder.sort(teammates, t => t.name)) {
        const provider = choices.get(AskAccounts.selectedId(orders, teammate.providerId, teammate));
        if (!Object.isUndefined(provider)) {
          const avatar = { initials: TeammateName.initials(teammate.name), color: colors.get(teammate.id) ?? null };
          rows.push({ id: teammate.id, name: teammate.name, avatar, provider });
        }
      }
    }
    return DispatchedMethod.replyOf(this.method, context.payload, rows);
  }

  private static modelOf(model: ProviderModel): JsonObject {
    const efforts = (model.effortLevels ?? []).map(id => ({ id, displayName: model.effortNames[id] ?? id }));
    return { id: model.id, displayName: model.displayName, isDefault: model.isDefault, efforts, defaultEffort: model.defaultEffort };
  }
}
