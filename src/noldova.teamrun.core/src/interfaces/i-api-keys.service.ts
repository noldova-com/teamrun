/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApiKey, ApiKeyCreateParams, ApiKeyIdParams, ApiKeyRenameParams, Provider, ProviderApiKeySetParams } from "@noldova/teamrun.protocol";

export interface IApiKeysService {
  listAsync(): Promise<readonly ApiKey[]>;
  createAsync(params: ApiKeyCreateParams): Promise<ApiKey>;
  renameAsync(params: ApiKeyRenameParams): Promise<ApiKey>;
  removeAsync(params: ApiKeyIdParams): Promise<void>;
  setProviderKeyAsync(params: ProviderApiKeySetParams): Promise<Provider>;
}
