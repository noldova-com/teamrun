/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonValue, JsonReader } from "@noldova/context.json";
import type { IApiKeysService, RequestDispatcher } from "@noldova/teamrun.core";
import { type ApiKey, type ApiKeyCreateParams, type ApiKeyIdParams, type ApiKeyRenameParams, type MethodName, type Provider, type ProviderApiKeySetParams,
  Request } from "@noldova/teamrun.protocol";

export class RecordingApiKeysService implements IApiKeysService {
  public readonly asked: string[] = [];
  private readonly key: ApiKey;
  private readonly provider: Provider;

  public constructor(key: ApiKey, provider: Provider) {
    this.key = key;
    this.provider = provider;
  }

  public static async answerAsync(dispatcher: RequestDispatcher, method: MethodName, payload: unknown): Promise<JsonValue> {
    return (await dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)))).payload;
  }

  public listAsync(): Promise<readonly ApiKey[]> {
    return Promise.resolve([this.key]);
  }

  public createAsync(params: ApiKeyCreateParams): Promise<ApiKey> {
    this.asked.push(`create ${params.label}`);
    return Promise.resolve(this.key);
  }

  public renameAsync(params: ApiKeyRenameParams): Promise<ApiKey> {
    this.asked.push(`rename ${params.label}`);
    return Promise.resolve(this.key);
  }

  public removeAsync(params: ApiKeyIdParams): Promise<void> {
    this.asked.push(`remove ${params.apiKeyId}`);
    return Promise.resolve();
  }

  public setProviderKeyAsync(params: ProviderApiKeySetParams): Promise<Provider> {
    this.asked.push(`set ${String(params.apiKeyId)}`);
    return Promise.resolve(this.provider.withApiKey(params.apiKeyId));
  }
}
