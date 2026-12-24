/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { CliCommandResult } from "@noldova/desktop.cli";
import { MethodName, PlanUsage, Provider, ProviderKind, ProviderKindListParams, type ProviderModelList } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ProvidersCommand extends TeamRunCommand {
  public readonly name: string = Resources.providersCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(_values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const providers = await this.client.listAsync(MethodName.ProviderList, null, signal, t => Provider.fromJson(t));
    const plans = await this.client.listAsync(MethodName.PlanUsageList, null, signal, t => PlanUsage.fromJson(t));
    const kinds = await this.client.listAsync(MethodName.ProviderKindList, new ProviderKindListParams(false).toJson(), signal, t => ProviderKind.fromJson(t));
    const catalogs = new Map<string, ProviderModelList | null>();
    await Promise.all(providers.filter(t => t.enabled).map(async t => catalogs.set(t.id, await this.client.findModelsAsync(t, signal))));
    const rows: JsonObject[] = [];
    const lines: string[] = [];
    for (const provider of providers) {
      const own = plans.filter(t => t.providerId === provider.id && t.kind === provider.kind);
      const windows = own.flatMap(t => t.windows);
      const resets = own.map(t => t.resets?.leftAt(Date.now()) ?? null).find(t => !Object.isNull(t)) ?? null;
      const catalog = catalogs.get(provider.id);
      const models = Object.isNullOrUndefined(catalog) ? null : catalog.models;
      rows.push({ ...provider.toJson(), [Resources.planWindowsField]: windows.map(t => ProvidersCommand.reported(t.toJson())),
        [Resources.planStopsField]: Resources.planStopsOf(own),
        [Resources.usageResetsField]: resets?.toJson() ?? null,
        [Resources.modelsField]: Object.isNull(models) ? null : models.map(t => t.toJson()) });
      lines.push(Resources.formatProvider(provider));
      if (own.some(t => t.usedUp || t.windows.length > 0))
        lines.push(Resources.formatPlans(own, kinds.find(t => t.id === provider.kind)?.limitPools ?? []));
      if (!Object.isNull(resets))
        lines.push(Resources.formatUsageResets(resets));
      if (catalogs.has(provider.id))
        lines.push(...Object.isNull(models) ? [Resources.modelsUnread]
          : models.length === 0 ? [Resources.modelsNotListed] : models.map(t => Resources.formatListedModel(t)));
    }
    return new CliCommandResult(rows, Resources.formatList(lines));
  }
}
