/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { ApiKey, ErrorCode, Provider } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IProviderApiKeys } from "../../interfaces/i-provider-api-keys.js";
import type { ISharedMcpSecrets } from "../../interfaces/i-shared-mcp-secrets.js";
import { StoredApiKey } from "../../models/stored-api-key.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class ApiKeyStore implements IProviderApiKeys {
  private readonly context: DatabaseContext;
  private readonly secrets: ISharedMcpSecrets;

  public constructor(context: DatabaseContext, secrets: ISharedMcpSecrets) {
    this.context = context;
    this.secrets = secrets;
  }

  public async readAllAsync(transaction?: SqlTransaction): Promise<readonly StoredApiKey[]> {
    const query = new SqlQuery(Resources.selectApiKeys);
    return (await (transaction ?? this.context.database.connection).queryAsync(query)).map(t => ApiKeyStore.read(t));
  }

  public async requireAsync(id: string, transaction?: SqlTransaction): Promise<StoredApiKey> {
    const stored = (await this.readAllAsync(transaction)).find(t => t.id === id);
    if (Object.isUndefined(stored))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatApiKeyNotFound(id), [id]);
    return stored;
  }

  public async readAsync(provider: Provider): Promise<string | null> {
    if (Object.isNull(provider.apiKeyId))
      return null;
    const stored = await this.requireAsync(provider.apiKeyId);
    let value: string | null;
    try {
      value = await this.secrets.readAsync(stored.reference);
    }
    catch (error) {
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatApiKeyUnreadable(stored.key.label, ApiKeyStore.describe(error)), [stored.id]);
    }
    if (Object.isNull(value))
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatApiKeyMissing(stored.key.label), [stored.id]);
    return value;
  }

  public async readCurrentAsync(provider: Provider): Promise<string | null> {
    const [record] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectProviderById, [provider.id]));
    if (Object.isUndefined(record))
      return null;
    const live = Provider.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson());
    if (!live.enabled || Object.isNull(live.apiKeyId) || live.apiKeyId !== provider.apiKeyId || live.profileDir !== provider.profileDir
      || live.serverAddress !== provider.serverAddress)
      return null;
    return await this.readAsync(live);
  }

  public async readLabelAsync(provider: Provider): Promise<string | null> {
    if (Object.isNull(provider.apiKeyId))
      return null;
    return (await this.readAllAsync()).find(t => t.id === provider.apiKeyId)?.key.label ?? null;
  }

  private static read(record: DataRecord): StoredApiKey {
    return new StoredApiKey(ApiKey.fromJson(JsonReader.parse(record.readString(Resources.jsonColumn)).toJson()), record.readString(Resources.referenceColumn));
  }

  private static describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
