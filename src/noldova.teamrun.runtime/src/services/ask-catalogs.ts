/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type SqlConnection, SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { type ProviderKindRegistry, Resources as CoreResources } from "@noldova/teamrun.core";
import { type Provider, type ProviderModel, type ProviderModelList, Resources as Fields } from "@noldova/teamrun.protocol";
import { PiAdapter } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";
import { AskAccounts } from "./ask-accounts.js";

export class AskCatalogs {
  private readonly readFor: WeakSet<ProviderModelList> = new WeakSet();
  private readonly pending: Map<string, ProviderModelList> = new Map();
  private readonly connection: SqlConnection;
  private readonly registry: ProviderKindRegistry;
  private readonly failed: () => void;

  public constructor(connection: SqlConnection, registry: ProviderKindRegistry, failed: () => void) {
    this.failed = failed;
    this.connection = connection;
    this.registry = registry;
  }

  public async saveAsync(provider: Provider, list: ProviderModelList, isolated: boolean = false,
    ordinary: ProviderModelList | null = null): Promise<void> {
    const adapter = AskAccounts.adapterOf(this.registry, provider);
    if (list.partial || list.awaitsTurn || list.signedIn === false || Object.isNull(adapter))
      return;
    if (!isolated && adapter instanceof PiAdapter) {
      if (!this.readFor.has(list)) {
        this.readFor.add(list);
        this.pending.set(provider.id, list);
        void this.readQuestionsAsync(adapter, provider, list).catch(this.failed);
      }
      return;
    }
    this.pending.delete(provider.id);
    const models = list.models.filter(t => Object.isNull(t.unavailableReason) && !AskAccounts.isPrivate(provider, t.id))
      .map(t => AskCatalogs.modelOf(provider, t));
    const json = JSON.stringify(models);
    const named = adapter instanceof PiAdapter ? ordinary : list;
    const names = Object.isNull(named) ? null : JSON.stringify(AskCatalogs.namesIn(provider, named));
    await this.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.saveAskModels, [json, provider.id, json, provider.profileDir, provider.serverAddress]));
      if (!Object.isNull(names))
        await transaction.executeAsync(new SqlQuery(Resources.saveAskModelNames, [names, provider.id, names, provider.profileDir, provider.serverAddress]));
    });
  }

  private async readQuestionsAsync(adapter: PiAdapter, provider: Provider, ordinary: ProviderModelList): Promise<void> {
    try {
      const list = await this.registry.usingAsync(adapter, () => adapter.listModels(provider, true, null, null, true));
      if (this.pending.get(provider.id) === ordinary)
        await this.saveAsync(provider, list, true, ordinary);
    }
    finally {
      if (this.pending.get(provider.id) === ordinary)
        this.pending.delete(provider.id);
    }
  }

  public async readAsync(): Promise<ReadonlyMap<string, JsonObject[]>> {
    const rows = await this.connection.queryAsync(new SqlQuery(Resources.readAskModels));
    return new Map(rows.map(row => {
      const models = JsonReader.parse(row.readString(CoreResources.jsonColumn)).readObjectArray(Resources.askModelsField);
      return [row.readString(Resources.idField), models.map(t => ({
        id: t.readString(Fields.idField),
        displayName: t.readString(Fields.displayNameField),
        isDefault: t.readBoolean(Fields.isDefaultField),
        efforts: t.readObjectArray(Resources.askEffortsField).map(u => ({
          id: u.readString(Fields.idField), displayName: u.readString(Fields.displayNameField)
        })),
        defaultEffort: t.readNullableString(Fields.defaultEffortField)
      }))];
    }));
  }

  public async lackingAsync(providers: readonly Provider[], model: string, transaction?: SqlTransaction): Promise<readonly string[]> {
    const rows = await (transaction ?? this.connection).queryAsync(new SqlQuery(Resources.selectLackingAskModel, [model]));
    const lacking = new Set(rows.map(t => t.readString(Resources.idField)));
    return providers.filter(t => lacking.has(t.id) && !AskAccounts.isPrivate(t, model)).map(t => t.id);
  }

  private static namesIn(provider: Provider, list: ProviderModelList): readonly string[] {
    const names = list.models.flatMap(t => [t.id, t.resolvedModel, ...t.movingIds]).filter(t => !Object.isNull(t));
    return [...new Set(names.filter(t => !AskAccounts.isPrivate(provider, t)))];
  }

  private static modelOf(provider: Provider, model: ProviderModel): JsonObject {
    const efforts = (model.effortLevels ?? []).filter(id => !AskAccounts.isPrivate(provider, id)).map(id => {
      const name = model.effortNames[id] ?? id;
      return { id, displayName: AskAccounts.isPrivate(provider, name) ? id : name };
    });
    const displayName = AskAccounts.isPrivate(provider, model.displayName) ? model.id : model.displayName;
    const defaultEffort = efforts.some(t => t.id === model.defaultEffort) ? model.defaultEffort : null;
    return { id: model.id, displayName, isDefault: model.isDefault, efforts, defaultEffort };
  }
}
