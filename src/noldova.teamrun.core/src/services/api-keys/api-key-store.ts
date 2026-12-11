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
import { ApiKey, type ApiKeyVendor, ErrorCode, Provider, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { ILog } from "../../interfaces/i-log.js";
import type { IProviderApiKeys } from "../../interfaces/i-provider-api-keys.js";
import type { ISharedMcpSecrets } from "../../interfaces/i-shared-mcp-secrets.js";
import { StoredApiKey } from "../../models/stored-api-key.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";

export class ApiKeyStore implements IProviderApiKeys {
  private readonly context: DatabaseContext;
  private readonly secrets: ISharedMcpSecrets;
  private readonly log: ILog | null;
  private readonly skipped: Set<string> = new Set<string>();

  public constructor(context: DatabaseContext, secrets: ISharedMcpSecrets, log: ILog | null = null) {
    this.context = context;
    this.secrets = secrets;
    this.log = log;
  }

  public async readAllAsync(transaction?: SqlTransaction): Promise<readonly StoredApiKey[]> {
    const query = new SqlQuery(Resources.selectApiKeys);
    return (await (transaction ?? this.context.database.connection).queryAsync(query)).map(t => this.read(t));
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
    if (!Provider.takesKeyOf(stored.key.vendor, provider.serverAddress))
      return null;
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

  public async readLabelAsync(provider: Provider): Promise<string | null> {
    if (Object.isNull(provider.apiKeyId))
      return null;
    const stored = (await this.readAllAsync()).find(t => t.id === provider.apiKeyId);
    return Object.isUndefined(stored) || !Provider.takesKeyOf(stored.key.vendor, provider.serverAddress) ? null : stored.key.label;
  }

  public async readVendorAsync(provider: Provider): Promise<ApiKeyVendor | null> {
    if (Object.isNull(provider.apiKeyId))
      return null;
    return (await this.readAllAsync()).find(t => t.id === provider.apiKeyId)?.key.vendor ?? null;
  }

  private read(record: DataRecord): StoredApiKey {
    const reader = JsonReader.parse(record.readString(Resources.jsonColumn));
    const key = ApiKey.fromJson(reader.toJson());
    if (Object.isNull(key.vendor) && !this.skipped.has(key.id)) {
      this.skipped.add(key.id);
      this.log?.write(Resources.formatApiKeyVendorDropped(reader.readNullableString(ProtocolResources.vendorField), key.id));
    }
    return new StoredApiKey(key, record.readString(Resources.referenceColumn));
  }

  private static describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
