/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { ApiKey, type ApiKeyCreateParams, type ApiKeyIdParams, type ApiKeyRenameParams, ErrorCode, Event, EventName, type Provider,
  type ProviderApiKeySetParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { ChangeEntity } from "../../enums/change-entity.js";
import type { IApiKeysService } from "../../interfaces/i-api-keys.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ISharedMcpSecrets } from "../../interfaces/i-shared-mcp-secrets.js";
import { RemovedApiKeyDigest } from "../../models/removed-api-key-digest.js";
import { StoredApiKey } from "../../models/stored-api-key.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { ApiKeyStore } from "./api-key-store.js";

export class ApiKeysService implements IApiKeysService {
  private readonly context: DatabaseContext;
  private readonly store: ApiKeyStore;
  private readonly registry: ProviderKindRegistry;
  private readonly providers: IProvidersService;
  private readonly secrets: ISharedMcpSecrets;
  private readonly events: IEventSink;
  private readonly log: ILog | null;

  public constructor(context: DatabaseContext, store: ApiKeyStore, registry: ProviderKindRegistry, providers: IProvidersService, secrets: ISharedMcpSecrets,
    events: IEventSink, log: ILog | null = null) {
    this.context = context;
    this.store = store;
    this.registry = registry;
    this.providers = providers;
    this.secrets = secrets;
    this.events = events;
    this.log = log;
  }

  public async listAsync(): Promise<readonly ApiKey[]> {
    return (await this.store.readAllAsync()).map(t => t.key);
  }

  public async createAsync(params: ApiKeyCreateParams): Promise<ApiKey> {
    const now = new Date().toISOString();
    const stored = new StoredApiKey(new ApiKey(crypto.randomUUID(), params.vendor, params.label.trim(), now, now), params.reference);
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      if ((await this.store.readAllAsync(transaction)).some(t => t.reference === params.reference))
        throw new ServiceException(ErrorCode.Conflict, Resources.apiKeyReferenceTaken, [params.reference]);
      const json = JSON.stringify(stored.key.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.insertApiKey, [stored.id, json, stored.reference, now, now]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.ApiKey, stored.id, ChangeOperation.Insert, json, transaction);
    });
    this.publishChanged();
    return stored.key;
  }

  public async renameAsync(params: ApiKeyRenameParams): Promise<ApiKey> {
    const renamed = await this.context.database.connection.runInTransactionAsync(async transaction => {
      const current = await this.store.requireAsync(params.apiKeyId, transaction);
      if (Object.isNull(current.key.vendor))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatApiKeyVendorGone(current.key.label), [current.id]);
      const now = new Date().toISOString();
      const stored = new StoredApiKey(new ApiKey(current.id, current.key.vendor, params.label.trim(), current.createdAt, now), current.reference);
      const json = JSON.stringify(stored.key.toJson());
      await transaction.executeAsync(new SqlQuery(Resources.updateApiKey, [json, now, stored.id]));
      await this.context.database.changeFeed.appendAsync(ChangeEntity.ApiKey, stored.id, ChangeOperation.Update, json, transaction);
      return stored;
    });
    this.publishChanged();
    return renamed.key;
  }

  public async removeAsync(params: ApiKeyIdParams): Promise<void> {
    const stored = await this.store.requireAsync(params.apiKeyId);
    const digest = await this.digestOfAsync(stored);
    for (const provider of (await this.providers.listAsync()).filter(t => t.apiKeyId === stored.id))
      await this.providers.setApiKeyAsync(provider.id, null);
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.deleteApiKey, [stored.id]));
      await this.context.recordDeletionAsync(ChangeEntity.ApiKey, stored.id, transaction);
      if (!Object.isNull(digest))
        await transaction.executeAsync(new SqlQuery(Resources.insertRemovedApiKeyDigest,
          [digest.id, digest.vendor, JSON.stringify(digest.toJson()), digest.removedAt]));
    });
    void this.secrets.removeAsync(stored.reference)
      .catch((error: unknown) => this.log?.write(Resources.formatApiKeySecretKept(stored.key.label, ApiKeysService.describe(error))));
    this.publishChanged();
  }

  public async setProviderKeyAsync(params: ProviderApiKeySetParams): Promise<Provider> {
    const provider = await this.providers.findAsync(params.providerId);
    if (Object.isNull(provider))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProviderNotFound(params.providerId), [params.providerId]);
    if (!Object.isNull(params.apiKeyId)) {
      const stored = await this.store.requireAsync(params.apiKeyId);
      const descriptor = this.registry.get(provider.kind).descriptor;
      if (Object.isNull(stored.key.vendor) || !descriptor.apiKeyVendors.includes(stored.key.vendor))
        throw new ServiceException(ErrorCode.InvalidParams, descriptor.apiKeyVendors.length === 0 ? Resources.formatApiKeysUnsupported(descriptor.displayName)
          : Resources.formatApiKeyOfAnotherVendor(descriptor.displayName, descriptor.apiKeyVendors, stored.key.label), [stored.id]);
    }
    return this.providers.setApiKeyAsync(provider.id, params.apiKeyId);
  }

  private async digestOfAsync(stored: StoredApiKey): Promise<RemovedApiKeyDigest | null> {
    const vendor = stored.key.vendor;
    if (Object.isNull(vendor))
      return null;
    let value: string | null;
    try {
      value = await this.secrets.readAsync(stored.reference);
    }
    catch {
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatApiKeyNotRemoved(stored.key.label), [stored.id]);
    }
    if (Object.isNull(value) || value.length < Resources.minimumKeptDigestLength) {
      this.log?.write(Resources.formatApiKeyDigestNotKept(stored.key.label));
      return null;
    }
    return RemovedApiKeyDigest.of(vendor, value, new Date().toISOString());
  }

  private publishChanged(): void {
    this.events.publish(new Event(EventName.ApiKeysChanged, null));
  }

  private static describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
